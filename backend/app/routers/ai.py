from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_optional_user, require_roles
from app.db.database import get_db
from app.db.models import Order, Product, ProductCondition, User, UserRole
from models.predictor import ml_predictor
from app.services.ai_service import (
    generate_admin_summary,
    generate_chat_reply,
    generate_listing_copy,
    translate_listing,
)

router = APIRouter(prefix="/api/ai", tags=["ai"])


class AIChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)


class AIChatResponse(BaseModel):
    reply: str
    provider: str
    recommended_product_ids: list[int]


class ListingHelperRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    category: str = "Electronics"
    condition: ProductCondition = ProductCondition.NEW
    brand_tier: str = "standard"


class ListingHelperResponse(BaseModel):
    description: str
    tags: str
    suggested_price: float
    price_min: float
    price_max: float
    provider: str


class TranslateRequest(BaseModel):
    title: str
    description: str
    target_language: str = "Amharic"


class TranslateResponse(BaseModel):
    title: str
    description: str
    target_language: str
    provider: str


@router.post("/chat", response_model=AIChatResponse)
def ai_chat(
    payload: AIChatRequest,
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
):
    scored = ml_predictor.smart_search(payload.message, limit=3)
    pids = [pid for pid, _ in scored]
    products = db.query(Product).filter(Product.id.in_(pids)).all() if pids else []
    catalog_ctx = "\n".join([f"- {p.title} (${p.price:.2f}, {p.category})" for p in products]) or "None"

    order_ctx = "Guest user"
    if current_user:
        orders = (
            db.query(Order)
            .filter(Order.buyer_id == current_user.id)
            .order_by(Order.created_at.desc())
            .limit(3)
            .all()
        )
        order_ctx = (
            "\n".join([f"- Order #{o.id}: {o.status.value} (${o.total_amount:.2f})" for o in orders])
            or "No orders yet"
        )

    reply, provider = generate_chat_reply(payload.message, catalog_ctx, order_ctx)
    return AIChatResponse(reply=reply, provider=provider, recommended_product_ids=pids)


@router.post("/listing-helper", response_model=ListingHelperResponse)
def listing_helper(payload: ListingHelperRequest):
    desc, tags, provider = generate_listing_copy(payload.title, payload.category, payload.condition.value)
    price_info = ml_predictor.predict_price(
        category=payload.category,
        condition=payload.condition.value,
        brand_tier=payload.brand_tier,
        title=payload.title,
    )
    return ListingHelperResponse(
        description=desc,
        tags=tags,
        suggested_price=price_info["suggested_price"],
        price_min=price_info["price_min"],
        price_max=price_info["price_max"],
        provider=provider,
    )


@router.post("/translate", response_model=TranslateResponse)
def translate(payload: TranslateRequest):
    t, d, provider = translate_listing(payload.title, payload.description, payload.target_language)
    return TranslateResponse(
        title=t,
        description=d,
        target_language=payload.target_language,
        provider=provider,
    )


@router.get("/admin-insights")
def admin_insights(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    total_revenue = db.query(func.coalesce(func.sum(Order.total_amount), 0.0)).scalar() or 0.0
    total_orders = db.query(func.count(Order.id)).scalar() or 0
    total_products = db.query(func.count(Product.id)).scalar() or 0
    total_users = db.query(func.count(User.id)).scalar() or 0

    top_cats = (
        db.query(Product.category, func.count(Product.id))
        .group_by(Product.category)
        .order_by(func.count(Product.id).desc())
        .limit(3)
        .all()
    )
    cats_str = ", ".join([f"{c} ({n})" for c, n in top_cats]) or "None"
    stats_text = (
        f"Revenue: ${total_revenue:.2f}, Orders: {total_orders}, "
        f"Products: {total_products}, Users: {total_users}, Top Categories: {cats_str}"
    )
    summary, provider = generate_admin_summary(stats_text)
    return {
        "total_revenue": round(float(total_revenue), 2),
        "total_orders": int(total_orders),
        "total_products": int(total_products),
        "total_users": int(total_users),
        "top_categories": [{"category": c, "count": n} for c, n in top_cats],
        "summary": summary,
        "provider": provider,
    }
