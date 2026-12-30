from typing import Annotated, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.db.database import get_db
from app.db.models import Product, Review, User, UserRole
from app.schemas.schemas import ProductCreate, ProductOut, ProductUpdate
from app.services.storage_service import upload_image_bytes
from models.predictor import ml_predictor

router = APIRouter(prefix="/api/products", tags=["products"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


@router.post(
    "/upload-image",
    responses={
        400: {"description": "Unsupported or oversized image"},
        502: {"description": "Storage upload failed"},
    },
)
async def upload_product_image(
    request: Request,
    file: Annotated[UploadFile, File()],
    _: Annotated[User, Depends(require_roles(UserRole.SELLER, UserRole.ADMIN))],
):
    content_type = file.content_type or ""
    ext = ALLOWED_IMAGE_TYPES.get(content_type)
    if not ext:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP, or GIF images are allowed")
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image size must be under 5MB")
    try:
        image_url = await upload_image_bytes(
            content=content,
            content_type=content_type,
            ext=ext,
            fallback_base_url=str(request.base_url),
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    return {"image_url": image_url}


def get_active_product_items(db: Session) -> list[tuple[int, str]]:
    active = db.query(Product).filter(Product.is_active == True).all()  # noqa: E712
    return [
        (int(p.id), f"{p.title} {p.category} {p.tags} {p.brand_tier} {p.description}")
        for p in active
    ]


def serialize_product(product: Product, db: Session) -> ProductOut:
    stats = (
        db.query(func.avg(Review.rating), func.count(Review.id))
        .filter(Review.product_id == product.id)
        .first()
    )
    avg_rating, review_count = stats if stats is not None else (None, 0)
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
        currency=product.currency or "USD",
        stock=product.stock,
        image_url=product.image_url,
        tags=product.tags,
        is_active=product.is_active,
        created_at=product.created_at,
        avg_rating=round(float(avg_rating), 2) if avg_rating is not None else None,
        review_count=review_count or 0,
        seller_name=seller_name,
    )


@router.get("", response_model=list[ProductOut])
def list_products(
    db: Annotated[Session, Depends(get_db)],
    category: Optional[str] = None,
    seller_id: Optional[int] = None,
    search: Optional[str] = None,
    min_price: Annotated[Optional[float], Query(ge=0)] = None,
    max_price: Annotated[Optional[float], Query(ge=0)] = None,
    limit: Annotated[int, Query(le=100)] = 40,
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
    q: Annotated[str, Query(min_length=1)],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(le=40)] = 12,
):
    scored = ml_predictor.smart_search(q, limit=limit)
    if not scored:
        return list_products(db=db, search=q, limit=limit)

    id_order = {pid: idx for idx, (pid, _) in enumerate(scored)}
    products = (
        db.query(Product)
        .filter(Product.id.in_(list(id_order.keys())), Product.is_active == True)  # noqa: E712
        .all()
    )
    products.sort(key=lambda p: id_order.get(p.id, 9999))
    return [serialize_product(p, db) for p in products]


@router.get(
    "/{product_id}",
    response_model=ProductOut,
    responses={404: {"description": "Product not found"}},
)
def get_product(product_id: int, db: Annotated[Session, Depends(get_db)]):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    return serialize_product(product, db)


@router.get("/{product_id}/similar", response_model=list[ProductOut])
def get_similar_products(
    product_id: int,
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(le=12)] = 4,
):
    scored = ml_predictor.similar_products(product_id, limit=limit)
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
    current_user: Annotated[User, Depends(require_roles(UserRole.SELLER, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    product = Product(
        seller_id=current_user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        condition=payload.condition,
        brand_tier=payload.brand_tier,
        price=payload.price,
        currency=payload.currency,
        stock=payload.stock,
        image_url=payload.image_url,
        tags=payload.tags,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    ml_predictor.refresh_recommender(get_active_product_items(db))
    return serialize_product(product, db)


@router.patch(
    "/{product_id}",
    response_model=ProductOut,
    responses={403: {"description": "Not your product"}, 404: {"description": "Product not found"}},
)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    current_user: Annotated[User, Depends(require_roles(UserRole.SELLER, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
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
    ml_predictor.refresh_recommender(get_active_product_items(db))
    return serialize_product(product, db)
