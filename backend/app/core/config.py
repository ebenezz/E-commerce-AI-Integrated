from functools import lru_cache
import os
from dotenv import load_dotenv

load_dotenv()


def _clean_env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip().strip('"').strip("'")


class Settings:
    DATABASE_URL: str = _clean_env("DATABASE_URL", "sqlite:///./ecommerce.db")
    JWT_SECRET: str = _clean_env("JWT_SECRET", "dev-super-secret-change-in-production")
    JWT_ALGORITHM: str = _clean_env("JWT_ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(_clean_env("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))
    STRIPE_SECRET_KEY: str = _clean_env("STRIPE_SECRET_KEY", "")
    STRIPE_WEBHOOK_SECRET: str = _clean_env("STRIPE_WEBHOOK_SECRET", "")
    CHAPA_SECRET_KEY: str = _clean_env("CHAPA_SECRET_KEY", "")
    CHAPA_CURRENCY: str = _clean_env("CHAPA_CURRENCY", "ETB")
    USD_TO_ETB_RATE: float = float(_clean_env("USD_TO_ETB_RATE", "125.0"))
    GEMINI_API_KEY: str = _clean_env("GEMINI_API_KEY", "")
    FRONTEND_URL: str = _clean_env("FRONTEND_URL", "").rstrip("/")
    SUPABASE_URL: str = _clean_env("SUPABASE_URL", "").rstrip("/")
    SUPABASE_SERVICE_ROLE_KEY: str = _clean_env("SUPABASE_SERVICE_ROLE_KEY", "")
    SUPABASE_STORAGE_BUCKET: str = _clean_env("SUPABASE_STORAGE_BUCKET", "ecommerce-platform")
    SMTP_HOST: str = _clean_env("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(_clean_env("SMTP_PORT", "587"))
    SMTP_USER: str = _clean_env("SMTP_USER", "")
    SMTP_PASSWORD: str = _clean_env("SMTP_PASSWORD", "").replace(" ", "")
    SMTP_FROM_EMAIL: str = _clean_env("SMTP_FROM_EMAIL", "")
    SMTP_FROM_NAME: str = _clean_env("SMTP_FROM_NAME", "ShopAI")


@lru_cache
def get_settings() -> Settings:
    return Settings()
