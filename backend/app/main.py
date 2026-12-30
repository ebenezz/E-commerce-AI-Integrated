from contextlib import asynccontextmanager
from pathlib import Path
import sys

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.core.config import get_settings  # noqa: E402
from app.db.database import Base, SessionLocal, engine, ensure_schema_columns  # noqa: E402
from app.db.models import Product  # noqa: E402
from app.routers import admin, ai, auth, complaints, messages, ml, notifications, orders, products, reviews  # noqa: E402
from models.predictor import ml_predictor  # noqa: E402

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    db = SessionLocal()
    try:
        active = db.query(Product).filter(Product.is_active == True).all()  # noqa: E712
        items = [
            (int(p.id), f"{p.title} {p.category} {p.tags} {p.brand_tier} {p.description}")
            for p in active
        ]
        ml_predictor.ensure_models(items)
    finally:
        db.close()
    yield


app = FastAPI(
    title="ShopAI Marketplace API",
    version="0.1.0",
    description="AI-integrated multi-vendor e-commerce MVP backend",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(products.router)
app.include_router(ml.router)
app.include_router(orders.router)
app.include_router(notifications.router)
app.include_router(reviews.router)
app.include_router(reviews.my_reviews_router)
app.include_router(messages.router)
app.include_router(ai.router)
app.include_router(admin.router)
app.include_router(complaints.router)

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "shopai-backend"}
