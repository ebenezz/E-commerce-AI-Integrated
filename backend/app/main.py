from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.db.database import Base, SessionLocal, engine
from app.ml.service import ml_service
from app.routers import admin, ai, auth, messages, ml, notifications, orders, products, reviews

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ml_service.ensure_models(db)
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
    allow_origins=[settings.FRONTEND_URL, "http://localhost:3000", "http://127.0.0.1:3000"],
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
app.include_router(messages.router)
app.include_router(ai.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "shopai-backend"}
