from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.security import get_optional_user
from app.db.database import get_db
from app.db.models import Order, OrderItem, Product, User
from app.routers.products import serialize_product
from app.schemas.schemas import (
    PricePredictionRequest,
    PricePredictionResponse,
    RecommendationOut,
)
from models.predictor import ml_predictor

router = APIRouter(prefix="/api/ml", tags=["ml"])


@router.get("/recommend", response_model=list[RecommendationOut])
def get_recommendations(
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(le=20)] = 6,
):
    bought_ids: list[int] = []
    if current_user is not None:
        rows = (
            db.query(OrderItem.product_id)
            .join(Order, Order.id == OrderItem.order_id)
            .filter(Order.buyer_id == current_user.id)
            .all()
        )
        bought_ids = [int(r[0]) for r in rows]

    fallback_products = (
        db.query(Product.id)
        .filter(Product.is_active == True)  # noqa: E712
        .order_by(Product.created_at.desc())
        .limit(limit)
        .all()
    )
    fallback_ids = [int(r[0]) for r in fallback_products]

    scored = ml_predictor.recommend_for_bought(bought_ids, fallback_ids, limit=limit)
    if not scored:
        return []

    score_map = {pid: (score, reason) for pid, score, reason in scored}
    products = (
        db.query(Product)
        .filter(Product.id.in_(list(score_map.keys())), Product.is_active == True)  # noqa: E712
        .all()
    )
    order_map = {pid: idx for idx, (pid, _, _) in enumerate(scored)}
    products.sort(key=lambda p: order_map.get(p.id, 9999))

    return [
        RecommendationOut(
            product=serialize_product(p, db),
            score=score_map[p.id][0],
            reason=score_map[p.id][1],
        )
        for p in products
    ]


@router.post("/predict-price", response_model=PricePredictionResponse)
def predict_price(payload: PricePredictionRequest):
    result = ml_predictor.predict_price(
        category=payload.category,
        condition=payload.condition.value,
        brand_tier=payload.brand_tier,
        title=payload.title,
    )
    return PricePredictionResponse(**result)
