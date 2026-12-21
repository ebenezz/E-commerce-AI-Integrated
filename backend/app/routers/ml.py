from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.security import get_optional_user
from app.db.database import get_db
from app.db.models import Product, User
from app.ml.service import ml_service
from app.routers.products import serialize_product
from app.schemas.schemas import (
    PricePredictionRequest,
    PricePredictionResponse,
    RecommendationOut,
)

router = APIRouter(prefix="/api/ml", tags=["ml"])


@router.get("/recommend", response_model=list[RecommendationOut])
def get_recommendations(
    limit: int = Query(default=6, le=20),
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    scored = ml_service.recommend_for_user(current_user, db, limit=limit)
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
    result = ml_service.predict_price(
        category=payload.category,
        condition=payload.condition.value,
        brand_tier=payload.brand_tier,
        title=payload.title,
    )
    return PricePredictionResponse(**result)
