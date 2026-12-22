from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.db.database import get_db
from app.db.models import Product, User, UserRole
from app.routers.products import get_active_product_items, serialize_product
from app.schemas.schemas import ProductOut, UserOut
from models.predictor import ml_predictor

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/users", response_model=list[UserOut])
def list_users(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [UserOut.model_validate(u) for u in users]


@router.patch(
    "/users/{user_id}/toggle",
    response_model=UserOut,
    responses={400: {"description": "Cannot deactivate own admin account"}, 404: {"description": "User not found"}},
)
def toggle_user_active(
    user_id: int,
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    if user_id == admin_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    setattr(user, "is_active", not bool(user.is_active))
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.get("/products", response_model=list[ProductOut])
def list_all_products(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    products = db.query(Product).order_by(Product.created_at.desc()).all()
    return [serialize_product(p, db) for p in products]


@router.patch(
    "/products/{product_id}/toggle",
    response_model=ProductOut,
    responses={404: {"description": "Product not found"}},
)
def toggle_product_active(
    product_id: int,
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    setattr(product, "is_active", not bool(product.is_active))
    db.commit()
    db.refresh(product)
    ml_predictor.refresh_recommender(get_active_product_items(db))
    return serialize_product(product, db)
