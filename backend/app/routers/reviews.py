from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import Product, Review, User, UserRole

router = APIRouter(prefix="/api/products", tags=["reviews"])
my_reviews_router = APIRouter(prefix="/api/reviews", tags=["reviews"])


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = Field(default="", max_length=1000)


class ReviewOut(BaseModel):
    id: int
    product_id: int
    buyer_id: int
    buyer_name: str
    rating: int
    comment: str
    created_at: str
    product_title: Optional[str] = None
    product_image: Optional[str] = None


@router.get("/{product_id}/reviews", response_model=list[ReviewOut])
def list_reviews(product_id: int, db: Annotated[Session, Depends(get_db)]):
    reviews = (
        db.query(Review)
        .filter(Review.product_id == product_id)
        .order_by(Review.created_at.desc())
        .all()
    )
    return [
        ReviewOut(
            id=r.id,
            product_id=r.product_id,
            buyer_id=r.buyer_id,
            buyer_name=r.buyer.full_name if r.buyer else "Buyer",
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at.isoformat(),
        )
        for r in reviews
    ]


@router.post(
    "/{product_id}/reviews",
    response_model=ReviewOut,
    status_code=status.HTTP_201_CREATED,
    responses={404: {"description": "Product not found"}},
)
def create_review(
    product_id: int,
    payload: ReviewCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    review = Review(
        product_id=product_id,
        buyer_id=current_user.id,
        rating=payload.rating,
        comment=(payload.comment or "").strip(),
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return ReviewOut(
        id=review.id,
        product_id=review.product_id,
        buyer_id=review.buyer_id,
        buyer_name=current_user.full_name,
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at.isoformat(),
        product_title=product.title,
        product_image=product.image_url,
    )


@my_reviews_router.get("/mine", response_model=list[ReviewOut])
def list_my_reviews(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    reviews = (
        db.query(Review)
        .filter(Review.buyer_id == current_user.id)
        .order_by(Review.created_at.desc())
        .all()
    )
    return [
        ReviewOut(
            id=r.id,
            product_id=r.product_id,
            buyer_id=r.buyer_id,
            buyer_name=current_user.full_name,
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at.isoformat(),
            product_title=r.product.title if r.product else f"Product #{r.product_id}",
            product_image=r.product.image_url if r.product else None,
        )
        for r in reviews
    ]


@my_reviews_router.get("/seller", response_model=list[ReviewOut])
def list_seller_reviews(
    current_user: Annotated[User, Depends(require_roles(UserRole.SELLER, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    reviews = (
        db.query(Review)
        .join(Product, Product.id == Review.product_id)
        .filter(Product.seller_id == current_user.id)
        .order_by(Review.created_at.desc())
        .all()
    )
    return [
        ReviewOut(
            id=r.id,
            product_id=r.product_id,
            buyer_id=r.buyer_id,
            buyer_name=r.buyer.full_name if r.buyer else "Buyer",
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at.isoformat(),
            product_title=r.product.title if r.product else f"Product #{r.product_id}",
            product_image=r.product.image_url if r.product else None,
        )
        for r in reviews
    ]
