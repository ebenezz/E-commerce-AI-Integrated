from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session
import stripe

from app.core.config import get_settings
from app.core.security import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import Notification, Order, OrderItem, OrderStatus, Product, User, UserRole
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/orders", tags=["orders"])


class CartItemIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0, le=50)


class CheckoutRequest(BaseModel):
    items: list[CartItemIn] = Field(min_length=1)
    shipping_address: str = Field(min_length=5, max_length=300)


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
        status=order.status,
        total_amount=round(order.total_amount, 2),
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


@router.post("/checkout")
def create_checkout(
    payload: CheckoutRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    line_items_stripe = []
    order_items = []
    total = 0.0

    for item in payload.items:
        product = db.query(Product).filter(Product.id == item.product_id, Product.is_active == True).first()  # noqa: E712
        if not product:
            raise HTTPException(status_code=404, detail=f"Product #{item.product_id} not found")
        if product.stock < item.quantity:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {product.title}")

        product.stock -= item.quantity
        total += product.price * item.quantity
        order_items.append(OrderItem(product_id=product.id, quantity=item.quantity, unit_price=product.price))
        line_items_stripe.append(
            {
                "price_data": {
                    "currency": "usd",
                    "product_data": {"name": product.title},
                    "unit_amount": int(round(product.price * 100)),
                },
                "quantity": item.quantity,
            }
        )

    order = Order(
        buyer_id=current_user.id,
        status=OrderStatus.PENDING,
        total_amount=round(total, 2),
        shipping_address=payload.shipping_address,
        payment_status="unpaid",
    )
    db.add(order)
    db.flush()
    for oi in order_items:
        oi.order_id = order.id
        db.add(oi)
    db.commit()
    db.refresh(order)

    # Use real Stripe Checkout if STRIPE_SECRET_KEY is configured, otherwise seamless test-mode fallback
    if settings.STRIPE_SECRET_KEY and settings.STRIPE_SECRET_KEY.startswith("sk_"):
        stripe.api_key = settings.STRIPE_SECRET_KEY
        session = stripe.checkout.Session.create(
            payment_method_types=["card"],
            line_items=line_items_stripe,
            mode="payment",
            success_url=f"{settings.FRONTEND_URL}/checkout/success?order_id={order.id}&session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{settings.FRONTEND_URL}/cart?cancelled=true",
            metadata={"order_id": str(order.id)},
        )
        order.stripe_session_id = session.id
        db.commit()
        return {"checkout_url": session.url, "order_id": order.id, "mode": "stripe"}

    demo_session_id = f"cs_test_demo_{order.id}"
    order.stripe_session_id = demo_session_id
    db.commit()
    return {
        "checkout_url": f"{settings.FRONTEND_URL}/checkout/success?order_id={order.id}&session_id={demo_session_id}&demo=true",
        "order_id": order.id,
        "mode": "stripe_demo",
    }


@router.post("/{order_id}/confirm", response_model=OrderOut)
def confirm_order_payment(
    order_id: int,
    session_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.buyer_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized")

    if order.payment_status != "paid":
        settings = get_settings()
        if (
            settings.STRIPE_SECRET_KEY
            and settings.STRIPE_SECRET_KEY.startswith("sk_")
            and session_id
            and not session_id.startswith("cs_test_demo_")
        ):
            stripe.api_key = settings.STRIPE_SECRET_KEY
            session = stripe.checkout.Session.retrieve(session_id)
            if session.payment_status != "paid":
                raise HTTPException(status_code=400, detail="Stripe payment not completed")

        order.payment_status = "paid"
        order.status = OrderStatus.CONFIRMED
        db.add(
            Notification(
                user_id=order.buyer_id,
                title="Payment Confirmed",
                body=f"Order #{order.id} (${order.total_amount:.2f}) is confirmed and being prepared.",
            )
        )
        notified_sellers = set()
        for item in order.items:
            if item.product and item.product.seller_id not in notified_sellers:
                notified_sellers.add(item.product.seller_id)
                db.add(
                    Notification(
                        user_id=item.product.seller_id,
                        title="New Paid Order",
                        body=f"Order #{order.id} includes your item: {item.product.title}.",
                    )
                )
        db.commit()
        db.refresh(order)

    return serialize_order(order)


@router.post("/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: Optional[str] = Header(default=None, alias="Stripe-Signature"),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    payload = await request.body()
    if settings.STRIPE_WEBHOOK_SECRET and stripe_signature:
        try:
            event = stripe.Webhook.construct_event(payload, stripe_signature, settings.STRIPE_WEBHOOK_SECRET)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature")
    else:
        import json
        event = json.loads(payload.decode("utf-8"))

    if event.get("type") == "checkout.session.completed":
        session_obj = event["data"]["object"]
        order_id = session_obj.get("metadata", {}).get("order_id")
        if order_id:
            order = db.query(Order).filter(Order.id == int(order_id)).first()
            if order and order.payment_status != "paid":
                order.payment_status = "paid"
                order.status = OrderStatus.CONFIRMED
                db.commit()
    return {"received": True}


@router.get("", response_model=list[OrderOut])
def list_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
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


@router.patch("/{order_id}/status", response_model=OrderOut)
def update_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    current_user: User = Depends(require_roles(UserRole.SELLER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if current_user.role == UserRole.SELLER:
        owns_item = any(item.product and item.product.seller_id == current_user.id for item in order.items)
        if not owns_item:
            raise HTTPException(status_code=403, detail="Not authorized for this order")

    order.status = payload.status
    db.add(
        Notification(
            user_id=order.buyer_id,
            title="Order Status Updated",
            body=f"Order #{order.id} is now {payload.status.value}.",
        )
    )
    db.commit()
    db.refresh(order)
    return serialize_order(order)
