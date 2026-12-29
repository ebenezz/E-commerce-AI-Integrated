import logging

from google import genai
from google.genai import types

from app.core.config import get_settings

logger = logging.getLogger(__name__)

GEMINI_MODELS = ("gemini-3.8-flash", "gemini-3.5-flash-lite")


def _call_gemini(prompt: str) -> tuple[str, str] | None:
    settings = get_settings()
    if not settings.GEMINI_API_KEY:
        return None
    client = genai.Client(
        api_key=settings.GEMINI_API_KEY,
        http_options=types.HttpOptions(timeout=8000),
    )
    for model_name in GEMINI_MODELS:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            if response.text:
                return response.text.strip(), model_name
        except Exception as exc:
            logger.warning("Gemini call failed for %s: %s", model_name, exc)
    return None


def generate_chat_reply(message: str, catalog_context: str, order_context: str) -> tuple[str, str]:
    prompt = (
        "You are ShopAI, a helpful e-commerce shopping assistant. "
        "Use the catalog and order context below to answer concisely in 2-4 sentences.\n\n"
        f"Catalog matches:\n{catalog_context}\n\n"
        f"User orders:\n{order_context}\n\n"
        f"User question: {message}"
    )
    result = _call_gemini(prompt)
    if result:
        return result

    # Deterministic fallback when no GEMINI_API_KEY is configured
    if catalog_context and catalog_context != "None":
        return (
            f"Here are the closest matches from our store:\n{catalog_context}\n"
            "Click any item to view details, reviews, or chat directly with the seller.",
            "local-fallback",
        )
    return (
        "I can help you find products, check order status, or compare options. "
        "Try asking about electronics, fashion, home gear, or your recent orders!",
        "local-fallback",
    )


def generate_listing_copy(title: str, category: str, condition: str) -> tuple[str, str, str]:
    prompt = (
        f"Write a concise, compelling 2-sentence e-commerce product description and 4 comma-separated lowercase tags "
        f"for: Title='{title}', Category='{category}', Condition='{condition}'. "
        "Format exactly as:\nDESCRIPTION: <text>\nTAGS: <tag1,tag2,tag3,tag4>"
    )
    result = _call_gemini(prompt)
    if result:
        text, model_name = result
        if "DESCRIPTION:" in text and "TAGS:" in text:
            try:
                desc_part = text.split("DESCRIPTION:", 1)[1].split("TAGS:", 1)[0].strip()
                tags_part = text.split("TAGS:", 1)[1].strip()
                return desc_part, tags_part, model_name
            except Exception:
                pass

    fallback_desc = (
        f"High-quality {title} in {condition.replace('_', ' ')} condition, "
        f"ideal for shoppers looking for reliable {category.lower()} essentials."
    )
    words = [w.lower().strip(",.") for w in title.split() if len(w) > 2][:3]
    words.append(category.lower().split()[0])
    return fallback_desc, ",".join(dict.fromkeys(words)), "local-fallback"


def translate_listing(title: str, description: str, target_language: str) -> tuple[str, str, str]:
    prompt = (
        f"Translate the following product title and description into {target_language}. "
        "Format exactly as:\nTITLE: <translated title>\nDESCRIPTION: <translated description>\n\n"
        f"Title: {title}\nDescription: {description}"
    )
    result = _call_gemini(prompt)
    if result:
        text, model_name = result
        if "TITLE:" in text and "DESCRIPTION:" in text:
            try:
                t_part = text.split("TITLE:", 1)[1].split("DESCRIPTION:", 1)[0].strip()
                d_part = text.split("DESCRIPTION:", 1)[1].strip()
                return t_part, d_part, model_name
            except Exception:
                pass

    return f"[{target_language}] {title}", f"[{target_language}] {description}", "local-fallback"


def generate_admin_summary(stats_text: str) -> tuple[str, str]:
    prompt = (
        "You are an e-commerce analytics advisor. Summarize these store metrics in 3 short bullet points "
        "with one actionable recommendation:\n" + stats_text
    )
    result = _call_gemini(prompt)
    if result:
        return result
    return (
        f"Store Summary:\n{stats_text}\n• Recommendation: Feature top-selling categories on the homepage and send restock alerts for low-inventory items.",
        "local-fallback",
    )
