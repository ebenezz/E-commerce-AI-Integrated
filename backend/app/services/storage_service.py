from pathlib import Path
from uuid import uuid4

import httpx

from app.core.config import get_settings

UPLOADS_DIR = Path(__file__).resolve().parents[2] / "uploads"


async def upload_image_bytes(content: bytes, content_type: str, ext: str, fallback_base_url: str) -> str:
    """Upload image to Supabase Storage bucket if configured, otherwise save locally."""
    settings = get_settings()
    filename = f"products/{uuid4().hex}{ext}"

    if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
        bucket = settings.SUPABASE_STORAGE_BUCKET or "ecommerce-platform"
        upload_url = f"{settings.SUPABASE_URL}/storage/v1/object/{bucket}/{filename}"
        headers = {
            "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
            "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(upload_url, content=content, headers=headers)
            if resp.status_code not in (200, 201):
                raise RuntimeError(f"Supabase storage upload failed ({resp.status_code}): {resp.text}")
        return f"{settings.SUPABASE_URL}/storage/v1/object/public/{bucket}/{filename}"

    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    local_name = f"{uuid4().hex}{ext}"
    (UPLOADS_DIR / local_name).write_bytes(content)
    return f"{fallback_base_url.rstrip('/')}/uploads/{local_name}"
