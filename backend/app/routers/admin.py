from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import hash_password, require_roles
from app.db.database import get_db
from app.db.models import Notification, Order, Product, User, UserRole
from app.routers.products import get_active_product_items, serialize_product
from app.schemas.schemas import ProductOut, UserOut
from models.predictor import ml_predictor

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AdminUserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=100)
    role: UserRole = UserRole.BUYER
    store_name: Optional[str] = None


class AdminUserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[UserRole] = None
    store_name: Optional[str] = None
    is_active: Optional[bool] = None


class AdminUserOut(UserOut):
    orders_count: int = 0
    products_count: int = 0


def _serialize_admin_user(u: User, db: Session) -> AdminUserOut:
    orders_count = db.query(func.count(Order.id)).filter(Order.buyer_id == u.id).scalar() or 0
    products_count = db.query(func.count(Product.id)).filter(Product.seller_id == u.id).scalar() or 0
    base = UserOut.model_validate(u)
    return AdminUserOut(
        **base.model_dump(),
        orders_count=int(orders_count),
        products_count=int(products_count),
    )


@router.get("/users", response_model=list[AdminUserOut])
def list_users(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
    role: Optional[UserRole] = None,
    search: Optional[str] = None,
):
    query = db.query(User)
    if role is not None:
        query = query.filter(User.role == role)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter((User.full_name.ilike(like)) | (User.email.ilike(like)))
    users = query.order_by(User.created_at.desc()).all()
    return [_serialize_admin_user(u, db) for u in users]


@router.post(
    "/users",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    responses={409: {"description": "Email already registered"}},
)
def create_user(
    payload: AdminUserCreate,
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        store_name=payload.store_name.strip() if payload.role == UserRole.SELLER and payload.store_name else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    db.add(
        Notification(
            user_id=user.id,
            title="Account Created",
            body=f"Your {user.role.value} account was created by an administrator.",
        )
    )
    db.commit()
    return UserOut.model_validate(user)


@router.patch(
    "/users/{user_id}",
    response_model=UserOut,
    responses={
        400: {"description": "Cannot demote or deactivate own admin account"},
        404: {"description": "User not found"},
    },
)
def update_user(
    user_id: int,
    payload: AdminUserUpdate,
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user_id == admin_user.id:
        if payload.is_active is False:
            raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account")
        if payload.role is not None and payload.role != UserRole.ADMIN:
            raise HTTPException(status_code=400, detail="Cannot demote your own admin account")

    if payload.full_name is not None:
        setattr(user, "full_name", payload.full_name.strip())
    if payload.role is not None:
        setattr(user, "role", payload.role)
        if payload.role != UserRole.SELLER:
            setattr(user, "store_name", None)
    if payload.store_name is not None and (payload.role or user.role) == UserRole.SELLER:
        setattr(user, "store_name", payload.store_name.strip() or None)
    if payload.is_active is not None:
        setattr(user, "is_active", payload.is_active)

    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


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


@router.delete(
    "/users/{user_id}",
    responses={
        400: {"description": "Cannot delete own admin account"},
        404: {"description": "User not found"},
    },
)
def delete_user(
    user_id: int,
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    if user_id == admin_user.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    db.delete(user)
    db.commit()
    return {"ok": True}


@router.get("/analytics")
def get_admin_analytics(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    role_rows = db.query(User.role, func.count(User.id)).group_by(User.role).all()
    users_by_role = {"buyer": 0, "seller": 0, "admin": 0}
    for role, count in role_rows:
        key = role.value if hasattr(role, "value") else str(role)
        users_by_role[key] = int(count)

    signup_rows = (
        db.query(func.date(User.created_at).label("day"), func.count(User.id))
        .group_by(func.date(User.created_at))
        .order_by(func.date(User.created_at).asc())
        .all()
    )
    user_signups: list[dict] = []
    cumulative = 0
    for day, count in signup_rows:
        cnt = int(count)
        cumulative += cnt
        user_signups.append({"date": str(day), "count": cnt, "cumulative": cumulative})

    return {
        "users_by_role": users_by_role,
        "user_signups": user_signups,
    }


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
