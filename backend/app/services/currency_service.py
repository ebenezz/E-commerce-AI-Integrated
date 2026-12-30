import logging
import time

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_CACHE_TTL_SECONDS = 3600
_cached_rate: float | None = None
_cached_at: float = 0.0
_cached_source: str = "fallback"


def get_usd_to_etb_rate() -> tuple[float, str]:
    """Return (usd_to_etb_rate, source) with 1-hour in-memory cache."""
    global _cached_rate, _cached_at, _cached_source

    now = time.monotonic()
    if _cached_rate is not None and (now - _cached_at) < _CACHE_TTL_SECONDS:
        return _cached_rate, _cached_source

    try:
        resp = httpx.get("https://open.er-api.com/v6/latest/USD", timeout=5.0)
        if resp.status_code == 200:
            data = resp.json()
            etb = data.get("rates", {}).get("ETB") if isinstance(data, dict) else None
            if isinstance(etb, (int, float)) and etb > 0:
                _cached_rate = round(float(etb), 4)
                _cached_at = now
                _cached_source = "live"
                return _cached_rate, _cached_source
    except Exception as exc:
        logger.warning("Live FX rate fetch failed, using fallback rate: %s", exc)

    fallback = float(get_settings().USD_TO_ETB_RATE or 125.0)
    _cached_rate = fallback
    _cached_at = now
    _cached_source = "fallback"
    return fallback, _cached_source


def get_rates() -> dict:
    rate, source = get_usd_to_etb_rate()
    return {
        "base": "USD",
        "USD": 1.0,
        "ETB": rate,
        "source": source,
    }


def convert_amount(amount: float, from_currency: str, to_currency: str) -> float:
    src = (from_currency or "USD").upper()
    dst = (to_currency or "USD").upper()
    if src == dst:
        return round(float(amount), 2)

    rate, _ = get_usd_to_etb_rate()
    if src == "USD" and dst == "ETB":
        return round(float(amount) * rate, 2)
    if src == "ETB" and dst == "USD":
        return round(float(amount) / rate, 2)
    return round(float(amount), 2)
