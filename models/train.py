from pathlib import Path
import logging
import random
import sqlite3

import joblib
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

logger = logging.getLogger(__name__)

MODELS_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = MODELS_DIR / "artifacts"
RECOMMENDER_PATH = ARTIFACTS_DIR / "recommender.joblib"
PRICE_MODEL_PATH = ARTIFACTS_DIR / "price_model.joblib"
EMBEDDING_MODEL_NAME = "BAAI/bge-small-en-v1.5"

_embedding_model = None


def get_embedding_model():
    """Lazily load and cache the local ONNX semantic embedding model."""
    global _embedding_model
    if _embedding_model is None:
        try:
            from fastembed import TextEmbedding

            _embedding_model = TextEmbedding(model_name=EMBEDDING_MODEL_NAME)
        except Exception as exc:
            logger.warning("Semantic embedding model unavailable, using TF-IDF fallback: %s", exc)
            _embedding_model = False
    return _embedding_model if _embedding_model is not False else None


def encode_texts(texts: list[str]) -> np.ndarray | None:
    """Encode texts into L2-normalized dense semantic vectors."""
    if not texts:
        return None
    model = get_embedding_model()
    if model is None:
        return None
    try:
        vecs = np.asarray(list(model.embed(texts)), dtype=np.float32)
        norms = np.linalg.norm(vecs, axis=1, keepdims=True)
        norms = np.where(norms == 0, 1.0, norms)
        return vecs / norms
    except Exception as exc:
        logger.warning("Failed to compute semantic embeddings: %s", exc)
        return None

CATEGORY_BASE_PRICES = {
    "Electronics": (180, 1400),
    "Fashion": (25, 220),
    "Home & Living": (40, 450),
    "Services": (30, 350),
    "Books": (12, 65),
    "Sports & Outdoors": (35, 500),
}
CONDITION_MULTIPLIER = {
    "new": 1.0,
    "like_new": 0.85,
    "good": 0.70,
    "fair": 0.52,
}
TIER_MULTIPLIER = {
    "budget": 0.65,
    "standard": 1.0,
    "premium": 1.75,
}


def train_price_model() -> Path:
    """Train Model 2: RandomForestRegressor for Seller Price Suggestion."""
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    rng = random.Random(42)

    x_rows = []
    y_prices = []

    keywords_by_cat = {
        "Electronics": ["pro", "wireless", "smart", "4k", "laptop", "phone", "audio", "ssd"],
        "Fashion": ["cotton", "leather", "jacket", "sneakers", "minimal", "classic", "denim"],
        "Home & Living": ["ergonomic", "lamp", "espresso", "ceramic", "wood", "desk", "blender"],
        "Services": ["design", "repair", "consulting", "photography", "tutoring", "audit"],
        "Books": ["guide", "handbook", "edition", "programming", "business", "design"],
        "Sports & Outdoors": ["carbon", "running", "camping", "yoga", "fitness", "trail"],
    }

    for _ in range(1500):
        cat = rng.choice(list(CATEGORY_BASE_PRICES.keys()))
        cond = rng.choice(list(CONDITION_MULTIPLIER.keys()))
        tier = rng.choice(list(TIER_MULTIPLIER.keys()))
        kw = rng.sample(keywords_by_cat[cat], k=2)
        title = f"{tier} {kw[0]} {kw[1]}"

        low, high = CATEGORY_BASE_PRICES[cat]
        base = rng.uniform(low, high)
        price = base * CONDITION_MULTIPLIER[cond] * TIER_MULTIPLIER[tier]
        if any(w in title for w in ("pro", "laptop", "espresso", "carbon")):
            price *= 1.2
        noise = rng.uniform(0.92, 1.08)
        final_price = round(max(5.0, price * noise), 2)

        x_rows.append([cat, cond, tier, title])
        y_prices.append(final_price)

    features = np.array(x_rows, dtype=object)
    y = np.array(y_prices, dtype=float)

    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), [0, 1, 2]),
            ("title", TfidfVectorizer(max_features=80), 3),
        ]
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            (
                "regressor",
                RandomForestRegressor(
                    n_estimators=80,
                    min_samples_leaf=1,
                    max_features=1.0,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ],
        memory=None,
    )
    pipeline.fit(features, y)
    joblib.dump(pipeline, PRICE_MODEL_PATH)
    return PRICE_MODEL_PATH


def train_recommender_from_items(items: list[tuple[int, str]]) -> Path:
    """Train Model 1: Semantic embeddings + TF-IDF hybrid index from (product_id, text) pairs."""
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    product_ids = [pid for pid, _ in items]
    corpus = [text for _, text in items]

    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=3000)
    matrix = vectorizer.fit_transform(corpus) if corpus else None
    embeddings = encode_texts(corpus) if corpus else None

    artifact = {
        "vectorizer": vectorizer,
        "matrix": matrix,
        "embeddings": embeddings,
        "product_ids": product_ids,
    }
    joblib.dump(artifact, RECOMMENDER_PATH)
    return RECOMMENDER_PATH


if __name__ == "__main__":
    p_path = train_price_model()
    print(f"Trained price model -> {p_path}")

    db_path = MODELS_DIR.parent / "backend" / "ecommerce.db"
    if db_path.exists():
        conn = sqlite3.connect(db_path)
        rows = conn.execute(
            "SELECT id, title, category, tags, brand_tier, description FROM products WHERE is_active = 1"
        ).fetchall()
        conn.close()
        items = [(r[0], f"{r[1]} {r[2]} {r[3]} {r[4]} {r[5]}") for r in rows]
        r_path = train_recommender_from_items(items)
        print(f"Trained recommender on {len(items)} products -> {r_path}")
    else:
        print("No backend/ecommerce.db found yet; recommender will be built on seed/startup.")
