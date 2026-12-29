from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import hash_password, require_roles
from app.db.database import get_db
from app.db.models import Notification, Order, OrderItem, Product, Review, User, UserRole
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


def _serialize_admin_users_bulk(users: list[User], db: Session) -> list[AdminUserOut]:
    order_counts = {
        int(uid): int(cnt)
        for uid, cnt in db.query(Order.buyer_id, func.count(Order.id)).group_by(Order.buyer_id).all()
    }
    product_counts = {
        int(uid): int(cnt)
        for uid, cnt in db.query(Product.seller_id, func.count(Product.id)).group_by(Product.seller_id).all()
    }
    results: list[AdminUserOut] = []
    for u in users:
        base = UserOut.model_validate(u)
        results.append(
            AdminUserOut(
                **base.model_dump(),
                orders_count=order_counts.get(int(u.id), 0),
                products_count=product_counts.get(int(u.id), 0),
            )
        )
    return results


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
    return _serialize_admin_users_bulk(users, db)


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


class AdminBroadcastIn(BaseModel):
    target: str = Field(pattern="^(all|buyers|sellers|user)$")
    user_id: Optional[int] = None
    title: str = Field(min_length=2, max_length=150)
    body: str = Field(min_length=3, max_length=400)


class AdminProductOut(ProductOut):
    orders_count: int = 0
    units_sold: int = 0
    revenue: float = 0.0


class AdminNotificationOut(BaseModel):
    id: int
    user_id: int
    recipient_name: str
    recipient_email: str
    title: str
    body: str
    is_read: bool
    created_at: str


class AdminReviewOut(BaseModel):
    id: int
    product_id: int
    product_title: str
    seller_name: str
    buyer_name: str
    rating: int
    comment: str
    created_at: str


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

    order_status_rows = db.query(Order.status, func.count(Order.id)).group_by(Order.status).all()
    orders_by_status = {"pending": 0, "confirmed": 0, "shipped": 0, "delivered": 0, "cancelled": 0}
    for st, count in order_status_rows:
        key = st.value if hasattr(st, "value") else str(st)
        orders_by_status[key] = int(count)

    cat_count_rows = (
        db.query(Product.category, func.count(Product.id))
        .group_by(Product.category)
        .order_by(func.count(Product.id).desc())
        .all()
    )
    cat_rev_rows = (
        db.query(Product.category, func.coalesce(func.sum(OrderItem.unit_price * OrderItem.quantity), 0.0))
        .join(OrderItem, OrderItem.product_id == Product.id)
        .group_by(Product.category)
        .all()
    )
    rev_map = {str(c): round(float(r), 2) for c, r in cat_rev_rows}
    categories_breakdown = [
        {"category": str(c), "count": int(cnt), "revenue": rev_map.get(str(c), 0.0)}
        for c, cnt in cat_count_rows
    ]

    return {
        "users_by_role": users_by_role,
        "user_signups": user_signups,
        "orders_by_status": orders_by_status,
        "categories_breakdown": categories_breakdown,
    }


@router.get("/products", response_model=list[AdminProductOut])
def list_all_products(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    products = db.query(Product).order_by(Product.created_at.desc()).all()
    order_stats_rows = (
        db.query(
            OrderItem.product_id,
            func.count(func.distinct(OrderItem.order_id)),
            func.coalesce(func.sum(OrderItem.quantity), 0),
            func.coalesce(func.sum(OrderItem.quantity * OrderItem.unit_price), 0.0),
        )
        .group_by(OrderItem.product_id)
        .all()
    )
    order_stats = {
        int(pid): (int(oc or 0), int(units or 0), round(float(rev or 0.0), 2))
        for pid, oc, units, rev in order_stats_rows
    }

    review_stats_rows = (
        db.query(Review.product_id, func.avg(Review.rating), func.count(Review.id))
        .group_by(Review.product_id)
        .all()
    )
    review_stats = {
        int(pid): (round(float(avg), 2) if avg is not None else None, int(cnt or 0))
        for pid, avg, cnt in review_stats_rows
    }

    seller_names = {
        int(u.id): str(u.store_name or u.full_name)
        for u in db.query(User).filter(User.role.in_([UserRole.SELLER, UserRole.ADMIN])).all()
    }

    results: list[AdminProductOut] = []
    for p in products:
        pid = int(p.id)
        oc, units, rev = order_stats.get(pid, (0, 0, 0.0))
        avg_r, rev_cnt = review_stats.get(pid, (None, 0))
        results.append(
            AdminProductOut(
                id=pid,
                seller_id=int(p.seller_id),
                title=str(p.title),
                description=str(p.description),
                category=str(p.category),
                condition=p.condition,
                brand_tier=str(p.brand_tier),
                price=float(p.price),
                stock=int(p.stock),
                image_url=p.image_url,
                tags=str(p.tags),
                is_active=bool(p.is_active),
                created_at=p.created_at,
                avg_rating=avg_r,
                review_count=rev_cnt,
                seller_name=seller_names.get(int(p.seller_id)),
                orders_count=oc,
                units_sold=units,
                revenue=rev,
            )
        )
    return results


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


@router.delete(
    "/products/{product_id}",
    responses={404: {"description": "Product not found"}},
)
def delete_product(
    product_id: int,
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    db.delete(product)
    db.commit()
    ml_predictor.refresh_recommender(get_active_product_items(db))
    return {"ok": True}


@router.get("/reviews", response_model=list[AdminReviewOut])
def list_all_reviews(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    reviews = db.query(Review).order_by(Review.created_at.desc()).all()
    return [
        AdminReviewOut(
            id=r.id,
            product_id=r.product_id,
            product_title=r.product.title if r.product else f"Product #{r.product_id}",
            seller_name=(
                (r.product.seller.store_name or r.product.seller.full_name)
                if r.product and r.product.seller
                else "Seller"
            ),
            buyer_name=r.buyer.full_name if r.buyer else "Buyer",
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at.isoformat(),
        )
        for r in reviews
    ]


@router.delete(
    "/reviews/{review_id}",
    responses={404: {"description": "Review not found"}},
)
def delete_review(
    review_id: int,
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    review = db.query(Review).filter(Review.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    db.delete(review)
    db.commit()
    return {"ok": True}


@router.get("/notifications", response_model=list[AdminNotificationOut])
def list_all_notifications(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    notifs = db.query(Notification).order_by(Notification.created_at.desc()).limit(100).all()
    return [
        AdminNotificationOut(
            id=n.id,
            user_id=n.user_id,
            recipient_name=n.user.full_name if n.user else f"User #{n.user_id}",
            recipient_email=n.user.email if n.user else "",
            title=n.title,
            body=n.body,
            is_read=bool(n.is_read),
            created_at=n.created_at.isoformat(),
        )
        for n in notifs
    ]


@router.post(
    "/notifications/broadcast",
    responses={400: {"description": "User ID required for user target"}, 404: {"description": "Target user not found"}},
)
def broadcast_notification(
    payload: AdminBroadcastIn,
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    if payload.target == "user":
        if not payload.user_id:
            raise HTTPException(status_code=400, detail="user_id is required when target is 'user'")
        target_user = db.query(User).filter(User.id == payload.user_id).first()
        if not target_user:
            raise HTTPException(status_code=404, detail="Target user not found")
        recipients = [target_user]
    elif payload.target == "buyers":
        recipients = db.query(User).filter(User.role == UserRole.BUYER, User.is_active == True).all()  # noqa: E712
    elif payload.target == "sellers":
        recipients = db.query(User).filter(User.role == UserRole.SELLER, User.is_active == True).all()  # noqa: E712
    else:
        recipients = db.query(User).filter(User.is_active == True).all()  # noqa: E712

    for u in recipients:
        db.add(Notification(user_id=u.id, title=payload.title.strip(), body=payload.body.strip()))
    db.commit()
    return {"sent_count": len(recipients)}
