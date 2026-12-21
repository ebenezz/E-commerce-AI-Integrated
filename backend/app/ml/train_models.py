from pathlib import Path
import random

import joblib
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sqlalchemy.orm import Session

from app.db.models import Product

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
RECOMMENDER_PATH = ARTIFACTS_DIR / "recommender.joblib"
PRICE_MODEL_PATH = ARTIFACTS_DIR / "price_model.joblib"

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

    X_rows = []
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

        X_rows.append([cat, cond, tier, title])
        y_prices.append(final_price)

    X = np.array(X_rows, dtype=object)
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
            ("regressor", RandomForestRegressor(n_estimators=80, random_state=42, n_jobs=-1)),
        ]
    )
    pipeline.fit(X, y)
    joblib.dump(pipeline, PRICE_MODEL_PATH)
    return PRICE_MODEL_PATH


def train_recommender_model(db: Session) -> Path:
    """Train Model 1: TF-IDF content & smart search vectorizer on active products."""
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    products = db.query(Product).filter(Product.is_active == True).all()  # noqa: E712

    product_ids = []
    corpus = []
    for p in products:
        text = f"{p.title} {p.category} {p.tags} {p.brand_tier} {p.description}"
        product_ids.append(p.id)
        corpus.append(text)

    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=3000)
    if corpus:
        matrix = vectorizer.fit_transform(corpus)
    else:
        matrix = None

    artifact = {
        "vectorizer": vectorizer,
        "matrix": matrix,
        "product_ids": product_ids,
    }
    joblib.dump(artifact, RECOMMENDER_PATH)
    return RECOMMENDER_PATH
