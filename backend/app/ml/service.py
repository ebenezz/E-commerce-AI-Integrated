import joblib
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy.orm import Session

from app.db.models import Order, OrderItem, Product, User
from app.ml.train_models import (
    PRICE_MODEL_PATH,
    RECOMMENDER_PATH,
    train_price_model,
    train_recommender_model,
)


class MLService:
    def __init__(self):
        self._price_model = None
        self._recommender = None

    def ensure_models(self, db: Session) -> None:
        if not PRICE_MODEL_PATH.exists():
            train_price_model()
        if not RECOMMENDER_PATH.exists():
            train_recommender_model(db)
        self.reload_models()

    def reload_models(self) -> None:
        if PRICE_MODEL_PATH.exists():
            self._price_model = joblib.load(PRICE_MODEL_PATH)
        if RECOMMENDER_PATH.exists():
            self._recommender = joblib.load(RECOMMENDER_PATH)

    def refresh_recommender(self, db: Session) -> None:
        train_recommender_model(db)
        self._recommender = joblib.load(RECOMMENDER_PATH)

    def predict_price(self, category: str, condition: str, brand_tier: str, title: str) -> dict:
        if self._price_model is None:
            if not PRICE_MODEL_PATH.exists():
                train_price_model()
            self._price_model = joblib.load(PRICE_MODEL_PATH)

        X = np.array([[category, condition, brand_tier, title or category]], dtype=object)
        predicted = float(self._price_model.predict(X)[0])
        suggested = round(predicted, 2)
        return {
            "suggested_price": suggested,
            "price_min": round(suggested * 0.85, 2),
            "price_max": round(suggested * 1.15, 2),
            "model": "RandomForestRegressor",
        }

    def smart_search(self, query: str, db: Session, limit: int = 12) -> list[tuple[int, float]]:
        self.ensure_models(db)
        if not self._recommender or self._recommender["matrix"] is None or not query.strip():
            return []

        vectorizer = self._recommender["vectorizer"]
        matrix = self._recommender["matrix"]
        product_ids = self._recommender["product_ids"]

        q_vec = vectorizer.transform([query])
        scores = cosine_similarity(q_vec, matrix).flatten()
        ranked_idx = np.argsort(scores)[::-1]

        results = []
        for idx in ranked_idx:
            score = float(scores[idx])
            if score > 0.01:
                results.append((product_ids[idx], round(score, 4)))
            if len(results) >= limit:
                break
        return results

    def similar_products(self, product_id: int, db: Session, limit: int = 4) -> list[tuple[int, float]]:
        self.ensure_models(db)
        if not self._recommender or self._recommender["matrix"] is None:
            return []

        product_ids = self._recommender["product_ids"]
        if product_id not in product_ids:
            return []

        idx = product_ids.index(product_id)
        matrix = self._recommender["matrix"]
        scores = cosine_similarity(matrix[idx], matrix).flatten()
        ranked_idx = np.argsort(scores)[::-1]

        results = []
        for i in ranked_idx:
            pid = product_ids[i]
            if pid == product_id:
                continue
            results.append((pid, round(float(scores[i]), 4)))
            if len(results) >= limit:
                break
        return results

    def recommend_for_user(self, user: User | None, db: Session, limit: int = 6) -> list[tuple[int, float, str]]:
        self.ensure_models(db)
        if not self._recommender or self._recommender["matrix"] is None:
            return []

        product_ids = self._recommender["product_ids"]
        matrix = self._recommender["matrix"]

        # Find user's past purchased product IDs
        bought_ids: list[int] = []
        if user is not None:
            rows = (
                db.query(OrderItem.product_id)
                .join(Order, Order.id == OrderItem.order_id)
                .filter(Order.buyer_id == user.id)
                .all()
            )
            bought_ids = [r[0] for r in rows if r[0] in product_ids]

        if bought_ids:
            indices = [product_ids.index(pid) for pid in bought_ids]
            user_profile = np.asarray(matrix[indices].mean(axis=0))
            scores = cosine_similarity(user_profile, matrix).flatten()
            ranked_idx = np.argsort(scores)[::-1]
            results = []
            for i in ranked_idx:
                pid = product_ids[i]
                if pid in bought_ids:
                    continue
                results.append((pid, round(float(scores[i]), 4), "Based on your order history"))
                if len(results) >= limit:
                    break
            if results:
                return results

        # Cold-start fallback: top diverse products
        products = (
            db.query(Product)
            .filter(Product.is_active == True)  # noqa: E712
            .order_by(Product.created_at.desc())
            .limit(limit)
            .all()
        )
        return [(p.id, 1.0, "Popular pick") for p in products]


ml_service = MLService()
