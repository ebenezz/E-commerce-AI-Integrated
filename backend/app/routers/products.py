from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.db.database import get_db
from app.db.models import Product, Review, User, UserRole
from app.ml.service import ml_service
from app.schemas.schemas import ProductCreate, ProductOut, ProductUpdate

router = APIRouter(prefix="/api/products", tags=["products"])


def serialize_product(product: Product, db: Session) -> ProductOut:
    avg_rating, review_count = (
        db.query(func.avg(Review.rating), func.count(Review.id))
        .filter(Review.product_id == product.id)
        .first()
    )
    seller_name = product.seller.store_name or product.seller.full_name if product.seller else None
    return ProductOut(
        id=product.id,
        seller_id=product.seller_id,
        title=product.title,
        description=product.description,
        category=product.category,
        condition=product.condition,
        brand_tier=product.brand_tier,
        price=product.price,
        stock=product.stock,
        image_url=product.image_url,
        tags=product.tags,
        is_active=product.is_active,
        created_at=product.created_at,
        avg_rating=round(float(avg_rating), 2) if avg_rating is not None else None,
        review_count=int(review_count or 0),
        seller_name=seller_name,
    )


@router.get("", response_model=list[ProductOut])
def list_products(
    category: Optional[str] = None,
    seller_id: Optional[int] = None,
    search: Optional[str] = None,
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    limit: int = Query(default=40, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(Product).filter(Product.is_active == True)  # noqa: E712
    if category and category.lower() != "all":
        query = query.filter(Product.category == category)
    if seller_id is not None:
        query = query.filter(Product.seller_id == seller_id)
    if min_price is not None:
        query = query.filter(Product.price >= min_price)
    if max_price is not None:
        query = query.filter(Product.price <= max_price)
    if search:
        like = f"%{search}%"
        query = query.filter(
            (Product.title.ilike(like))
            | (Product.description.ilike(like))
            | (Product.tags.ilike(like))
        )

    products = query.order_by(Product.created_at.desc()).limit(limit).all()
    return [serialize_product(p, db) for p in products]


@router.get("/search/smart", response_model=list[ProductOut])
def smart_search_products(
    q: str = Query(min_length=1),
    limit: int = Query(default=12, le=40),
    db: Session = Depends(get_db),
):
    scored = ml_service.smart_search(q, db, limit=limit)
    if not scored:
        return list_products(search=q, limit=limit, db=db)

    id_order = {pid: idx for idx, (pid, _) in enumerate(scored)}
    products = (
        db.query(Product)
        .filter(Product.id.in_(list(id_order.keys())), Product.is_active == True)  # noqa: E712
        .all()
    )
    products.sort(key=lambda p: id_order.get(p.id, 9999))
    return [serialize_product(p, db) for p in products]


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    return serialize_product(product, db)


@router.get("/{product_id}/similar", response_model=list[ProductOut])
def get_similar_products(
    product_id: int,
    limit: int = Query(default=4, le=12),
    db: Session = Depends(get_db),
):
    scored = ml_service.similar_products(product_id, db, limit=limit)
    if not scored:
        return []
    id_order = {pid: idx for idx, (pid, _) in enumerate(scored)}
    products = (
        db.query(Product)
        .filter(Product.id.in_(list(id_order.keys())), Product.is_active == True)  # noqa: E712
        .all()
    )
    products.sort(key=lambda p: id_order.get(p.id, 9999))
    return [serialize_product(p, db) for p in products]


@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    current_user: User = Depends(require_roles(UserRole.SELLER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    product = Product(
        seller_id=current_user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        condition=payload.condition,
        brand_tier=payload.brand_tier,
        price=payload.price,
        stock=payload.stock,
        image_url=payload.image_url,
        tags=payload.tags,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    ml_service.refresh_recommender(db)
    return serialize_product(product, db)


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    current_user: User = Depends(require_roles(UserRole.SELLER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    if current_user.role != UserRole.ADMIN and product.seller_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your product")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, field, value)

    db.commit()
    db.refresh(product)
    ml_service.refresh_recommender(db)
    return serialize_product(product, db)
