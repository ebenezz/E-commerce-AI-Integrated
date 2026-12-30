from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.db.models import OrderStatus, ProductCondition, UserRole

BRAND_TIER_PATTERN = "^(budget|standard|premium)$"


class UserRegister(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=100)
    role: UserRole = UserRole.BUYER
    store_name: Optional[str] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: UserRole
    store_name: Optional[str] = None
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProductCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=5)
    category: str = Field(min_length=2, max_length=80)
    condition: ProductCondition = ProductCondition.NEW
    brand_tier: str = Field(default="standard", pattern=BRAND_TIER_PATTERN)
    price: float = Field(gt=0)
    currency: Literal["USD", "ETB"] = "USD"
    stock: int = Field(default=10, ge=0)
    image_url: Optional[str] = None
    tags: str = ""


class ProductUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, min_length=5)
    category: Optional[str] = None
    condition: Optional[ProductCondition] = None
    brand_tier: Optional[str] = Field(default=None, pattern=BRAND_TIER_PATTERN)
    price: Optional[float] = Field(default=None, gt=0)
    currency: Optional[Literal["USD", "ETB"]] = None
    stock: Optional[int] = Field(default=None, ge=0)
    image_url: Optional[str] = None
    tags: Optional[str] = None
    is_active: Optional[bool] = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    seller_id: int
    title: str
    description: str
    category: str
    condition: ProductCondition
    brand_tier: str
    price: float
    currency: str = "USD"
    stock: int
    image_url: Optional[str] = None
    tags: str
    is_active: bool
    created_at: datetime
    avg_rating: Optional[float] = None
    review_count: int = 0
    seller_name: Optional[str] = None


class PricePredictionRequest(BaseModel):
    category: str
    condition: ProductCondition = ProductCondition.NEW
    brand_tier: str = Field(default="standard", pattern=BRAND_TIER_PATTERN)
    title: str = ""


class PricePredictionResponse(BaseModel):
    suggested_price: float
    price_min: float
    price_max: float
    model: str = "RandomForestRegressor"


class RecommendationOut(BaseModel):
    product: ProductOut
    score: float
    reason: str
