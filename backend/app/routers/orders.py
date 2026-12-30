import json
import logging
from typing import Annotated, Literal, Optional
from urllib.parse import urlsplit
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Request
import httpx
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
import stripe

from app.core.config import get_settings
from app.core.security import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import Notification, Order, OrderItem, OrderStatus, Product, User, UserRole
from app.services.email_service import is_smtp_configured, send_order_confirmation_email

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/orders", tags=["orders"])


class CartItemIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0, le=50)


class CheckoutRequest(BaseModel):
    items: list[CartItemIn] = Field(min_length=1)
    shipping_address: str = Field(min_length=5, max_length=300)
    payment_method: Literal["stripe", "chapa"] = "stripe"


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class OrderItemOut(BaseModel):
    id: int
    product_id: int
    product_title: str
    image_url: Optional[str] = None
    quantity: int
    unit_price: float


class OrderOut(BaseModel):
    id: int
    buyer_id: int
    buyer_name: Optional[str] = None
    buyer_email: Optional[str] = None
    status: OrderStatus
    total_amount: float
    shipping_address: str
    payment_status: str
    stripe_session_id: Optional[str] = None
    created_at: str
    items: list[OrderItemOut]


def serialize_order(order: Order) -> OrderOut:
    return OrderOut(
        id=order.id,
        buyer_id=order.buyer_id,
        buyer_name=order.buyer.full_name if order.buyer else None,
        buyer_email=order.buyer.email if order.buyer else None,
        status=order.status,
        total_amount=round(float(order.total_amount), 2),
        shipping_address=order.shipping_address,
        payment_status=order.payment_status,
        stripe_session_id=order.stripe_session_id,
        created_at=order.created_at.isoformat(),
        items=[
            OrderItemOut(
                id=item.id,
                product_id=item.product_id,
                product_title=item.product.title if item.product else f"Product #{item.product_id}",
                image_url=item.product.image_url if item.product else None,
                quantity=item.quantity,
                unit_price=item.unit_price,
            )
            for item in order.items
        ],
    )


def _resolve_frontend_url(request: Request, configured_url: str) -> str:
    origin = (request.headers.get("origin") or "").strip().rstrip("/")
    if origin.startswith(("http://", "https://")):
        return origin
    referer = (request.headers.get("referer") or "").strip()
    if referer.startswith(("http://", "https://")):
        parsed = urlsplit(referer)
        if parsed.scheme and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}"
    if configured_url:
        return configured_url if configured_url.startswith(("http://", "https://")) else f"https://{configured_url}"
    raise HTTPException(
        status_code=500,
        detail="FRONTEND_URL is not configured and request Origin header is missing.",
    )


def _build_order_from_cart(
    items: list[CartItemIn],
    shipping_address: str,
    buyer_id: int,
    db: Session,
) -> tuple[Order, list[dict]]:
    line_items_stripe: list[dict] = []
    order_items: list[OrderItem] = []
    total = 0.0

    for item in items:
        product = (
            db.query(Product)
            .filter(Product.id == item.product_id, Product.is_active == True)  # noqa: E712
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product #{item.product_id} not found")
        if int(product.stock) < item.quantity:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {product.title}")

        setattr(product, "stock", int(product.stock) - item.quantity)
        total += float(product.price) * item.quantity
        order_items.append(OrderItem(product_id=product.id, quantity=item.quantity, unit_price=product.price))
        line_items_stripe.append(
            {
                "price_data": {
                    "currency": "usd",
                    "product_data": {"name": str(product.title)},
                    "unit_amount": int(round(float(product.price) * 100)),
                },
                "quantity": item.quantity,
            }
        )

    order = Order(
        buyer_id=buyer_id,
        status=OrderStatus.PENDING,
        total_amount=round(total, 2),
        shipping_address=shipping_address,
        payment_status="unpaid",
    )
    db.add(order)
    db.flush()
    for oi in order_items:
        setattr(oi, "order_id", order.id)
        db.add(oi)
    db.commit()
    db.refresh(order)
    if is_smtp_configured() and order.buyer and order.buyer.email:
        send_order_confirmation_email(
            str(order.buyer.email),
            str(order.buyer.full_name or "Customer"),
            int(order.id),
            float(order.total_amount),
        )
    return order, line_items_stripe


def _rollback_order(order: Order, items: list[CartItemIn], db: Session) -> None:
    for item in items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        if product:
            setattr(product, "stock", int(product.stock) + item.quantity)
    db.delete(order)
    db.commit()


def _mark_order_paid(order: Order, db: Session) -> None:
    setattr(order, "payment_status", "paid")
    setattr(order, "status", OrderStatus.CONFIRMED)
    db.add(
        Notification(
            user_id=order.buyer_id,
            title="Payment Confirmed",
            body=f"Order #{order.id} (${float(order.total_amount):.2f}) is confirmed and being prepared.",
        )
    )
    notified_sellers: set[int] = set()
    for item in order.items:
        if item.product and int(item.product.seller_id) not in notified_sellers:
            seller_id = int(item.product.seller_id)
            notified_sellers.add(seller_id)
            db.add(
                Notification(
                    user_id=seller_id,
                    title="New Paid Order",
                    body=f"Order #{order.id} includes your item: {item.product.title}.",
                )
            )
    db.commit()
    db.refresh(order)
    if is_smtp_configured() and order.buyer and order.buyer.email:
        send_order_confirmation_email(
            str(order.buyer.email),
            str(order.buyer.full_name or "Customer"),
            int(order.id),
            float(order.total_amount),
        )


@router.post(
    "/checkout",
    responses={
        400: {"description": "Insufficient stock"},
        404: {"description": "Product not found"},
        502: {"description": "Stripe checkout error"},
    },
)
def create_checkout(
    payload: CheckoutRequest,
    request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    settings = get_settings()
    order, line_items_stripe = _build_order_from_cart(
        payload.items, payload.shipping_address, int(current_user.id), db
    )
    frontend_url = _resolve_frontend_url(request, settings.FRONTEND_URL)

    if payload.payment_method == "chapa":
        tx_ref = f"shopai-order-{order.id}-{uuid.uuid4().hex[:8]}"
        if settings.CHAPA_SECRET_KEY:
            name_parts = (current_user.full_name or "ShopAI Customer").strip().split(None, 1)
            first_name = name_parts[0]
            last_name = name_parts[1] if len(name_parts) > 1 else "Customer"
            is_chapa_v2 = settings.CHAPA_SECRET_KEY.startswith(("CHAPA_TEST_", "CHAPA_LIVE_"))

            if is_chapa_v2:
                chapa_url = "https://api.chapa.global/v2/payments/hosted"
                chapa_headers = {
                    "Authorization": f"Bearer {settings.CHAPA_SECRET_KEY}",
                    "Content-Type": "application/json",
                    "Idempotency-Key": tx_ref,
                }
                chapa_payload: dict[str, object] = {
                    "amount": int(round(float(order.total_amount) * 100)),
                    "currency": settings.CHAPA_CURRENCY or "ETB",
                    "merchant_reference": tx_ref,
                    "customer": {
                        "first_name": first_name,
                        "last_name": last_name,
                        "email": str(current_user.email),
                    },
                    "return_url": f"{frontend_url}/checkout/success?order_id={order.id}&tx_ref={tx_ref}&provider=chapa",
                    "meta": {"order_id": str(order.id)},
                }
            else:
                chapa_url = "https://api.chapa.co/v1/transaction/initialize"
                chapa_headers = {
                    "Authorization": f"Bearer {settings.CHAPA_SECRET_KEY}",
                    "Content-Type": "application/json",
                }
                chapa_payload = {
                    "amount": f"{order.total_amount:.2f}",
                    "currency": settings.CHAPA_CURRENCY or "ETB",
                    "email": current_user.email,
                    "first_name": first_name,
                    "last_name": last_name,
                    "tx_ref": tx_ref,
                    "return_url": f"{frontend_url}/checkout/success?order_id={order.id}&tx_ref={tx_ref}&provider=chapa",
                    "customization": {
                        "title": "ShopAI Checkout",
                        "description": f"Order {order.id} payment",
                    },
                }

            try:
                resp = httpx.post(
                    chapa_url,
                    headers=chapa_headers,
                    json=chapa_payload,
                    timeout=15.0,
                )
                data = resp.json()
                inner = data.get("data") if isinstance(data, dict) else None
                checkout_url = inner.get("checkout_url") if isinstance(inner, dict) else None
                status_ok = str(data.get("status", "")).lower() == "success" if isinstance(data, dict) else False
                if resp.status_code not in (200, 201) or not status_ok or not checkout_url:
                    logger.warning("Chapa initialize failed (%s): %s", resp.status_code, data)
                    msg = data.get("message") if isinstance(data, dict) else None
                    raise ValueError(msg or f"HTTP {resp.status_code}")
            except Exception as exc:
                logger.warning("Chapa checkout error for order %s: %s", order.id, exc)
                _rollback_order(order, payload.items, db)
                raise HTTPException(status_code=502, detail=f"Chapa checkout error: {str(exc)}")

            setattr(order, "stripe_session_id", tx_ref)
            db.commit()
            return {"checkout_url": checkout_url, "order_id": order.id, "mode": "chapa"}

        demo_tx_ref = f"chapa_demo_{order.id}"
        setattr(order, "stripe_session_id", demo_tx_ref)
        db.commit()
        return {
            "checkout_url": f"{frontend_url}/checkout/success?order_id={order.id}&tx_ref={demo_tx_ref}&provider=chapa&demo=true",
            "order_id": order.id,
            "mode": "chapa_demo",
        }

    if settings.STRIPE_SECRET_KEY and settings.STRIPE_SECRET_KEY.startswith("sk_"):
        stripe.api_key = settings.STRIPE_SECRET_KEY
        try:
            session = stripe.checkout.Session.create(
                line_items=line_items_stripe,  # type: ignore[arg-type]
                mode="payment",
                success_url=f"{frontend_url}/checkout/success?order_id={order.id}&session_id={{CHECKOUT_SESSION_ID}}",
                cancel_url=f"{frontend_url}/cart?cancelled=true",
                metadata={"order_id": str(order.id)},
            )
        except Exception as exc:
            _rollback_order(order, payload.items, db)
            raise HTTPException(status_code=502, detail=f"Stripe checkout error: {str(exc)}")

        setattr(order, "stripe_session_id", session.id)
        db.commit()
        return {"checkout_url": session.url, "order_id": order.id, "mode": "stripe"}

    demo_session_id = f"cs_test_demo_{order.id}"
    setattr(order, "stripe_session_id", demo_session_id)
    db.commit()
    return {
        "checkout_url": f"{frontend_url}/checkout/success?order_id={order.id}&session_id={demo_session_id}&demo=true",
        "order_id": order.id,
        "mode": "stripe_demo",
    }


@router.post(
    "/{order_id}/confirm",
    response_model=OrderOut,
    responses={
        400: {"description": "Stripe payment not completed"},
        403: {"description": "Not authorized"},
        404: {"description": "Order not found"},
    },
)
def confirm_order_payment(
    order_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_id: Optional[str] = None,
    tx_ref: Optional[str] = None,
    provider: Optional[str] = None,
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.buyer_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized")

    if order.payment_status != "paid":
        settings = get_settings()
        is_chapa = provider == "chapa" or (tx_ref is not None)
        if is_chapa:
            ref = tx_ref or order.stripe_session_id
            is_live_chapa = (
                bool(settings.CHAPA_SECRET_KEY)
                and ref is not None
                and not ref.startswith("chapa_demo_")
            )
            if is_live_chapa and ref:
                is_chapa_v2 = settings.CHAPA_SECRET_KEY.startswith(("CHAPA_TEST_", "CHAPA_LIVE_"))
                verify_url = (
                    f"https://api.chapa.global/v2/payments/{ref}/verify"
                    if is_chapa_v2
                    else f"https://api.chapa.co/v1/transaction/verify/{ref}"
                )
                try:
                    resp = httpx.get(
                        verify_url,
                        headers={"Authorization": f"Bearer {settings.CHAPA_SECRET_KEY}"},
                        timeout=15.0,
                    )
                    data = resp.json()
                    inner = data.get("data") if isinstance(data, dict) else None
                    tx_status = inner.get("status") if isinstance(inner, dict) else None
                    status_ok = str(data.get("status", "")).lower() == "success" if isinstance(data, dict) else False
                    if resp.status_code != 200 or not status_ok or str(tx_status or "").lower() != "success":
                        logger.warning("Chapa verify failed (%s) for %s: %s", resp.status_code, ref, data)
                        raise HTTPException(status_code=400, detail="Chapa payment not completed")
                except HTTPException:
                    raise
                except Exception as exc:
                    raise HTTPException(status_code=502, detail=f"Chapa verification error: {str(exc)}")
        else:
            is_live_stripe = (
                settings.STRIPE_SECRET_KEY.startswith("sk_")
                and session_id is not None
                and not session_id.startswith("cs_test_demo_")
            )
            if is_live_stripe and session_id:
                stripe.api_key = settings.STRIPE_SECRET_KEY
                session = stripe.checkout.Session.retrieve(session_id)
                if session.payment_status != "paid":
                    raise HTTPException(status_code=400, detail="Stripe payment not completed")

        _mark_order_paid(order, db)

    return serialize_order(order)


@router.post(
    "/webhook",
    responses={400: {"description": "Invalid Stripe webhook signature"}},
)
async def stripe_webhook(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    stripe_signature: Annotated[Optional[str], Header(alias="Stripe-Signature")] = None,
):
    settings = get_settings()
    payload = await request.body()
    if settings.STRIPE_WEBHOOK_SECRET and stripe_signature:
        try:
            event = stripe.Webhook.construct_event(payload, stripe_signature, settings.STRIPE_WEBHOOK_SECRET)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature")
    else:
        event = json.loads(payload.decode("utf-8"))

    event_type = event["type"] if isinstance(event, dict) else getattr(event, "type", None)
    if event_type == "checkout.session.completed":
        data_obj = event["data"]["object"] if isinstance(event, dict) else event.data.object
        metadata = data_obj.get("metadata", {}) if isinstance(data_obj, dict) else getattr(data_obj, "metadata", {})
        order_id = metadata.get("order_id") if metadata else None
        if order_id:
            order = db.query(Order).filter(Order.id == int(order_id)).first()
            if order and order.payment_status != "paid":
                _mark_order_paid(order, db)
    return {"received": True}


@router.get("", response_model=list[OrderOut])
def list_orders(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    if current_user.role == UserRole.ADMIN:
        orders = db.query(Order).order_by(Order.created_at.desc()).all()
    elif current_user.role == UserRole.SELLER:
        orders = (
            db.query(Order)
            .join(OrderItem, OrderItem.order_id == Order.id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == current_user.id)
            .distinct()
            .order_by(Order.created_at.desc())
            .all()
        )
    else:
        orders = (
            db.query(Order)
            .filter(Order.buyer_id == current_user.id)
            .order_by(Order.created_at.desc())
            .all()
        )
    return [serialize_order(o) for o in orders]


@router.patch(
    "/{order_id}/status",
    response_model=OrderOut,
    responses={
        403: {"description": "Not authorized for this order"},
        404: {"description": "Order not found"},
    },
)
def update_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    current_user: Annotated[User, Depends(require_roles(UserRole.SELLER, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if current_user.role == UserRole.SELLER:
        owns_item = any(item.product and item.product.seller_id == current_user.id for item in order.items)
        if not owns_item:
            raise HTTPException(status_code=403, detail="Not authorized for this order")

    setattr(order, "status", payload.status)
    db.add(
        Notification(
            user_id=order.buyer_id,
            title="Order Status Updated",
            body=f"Order #{order.id} is now {payload.status.value}.",
        )
    )
    db.commit()
    db.refresh(order)
    if is_smtp_configured() and order.buyer and order.buyer.email:
        send_order_confirmation_email(
            str(order.buyer.email),
            str(order.buyer.full_name or "Customer"),
            int(order.id),
            float(order.total_amount),
        )
    return serialize_order(order)
