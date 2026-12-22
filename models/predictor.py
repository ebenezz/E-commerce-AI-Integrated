import joblib
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from models.train import (
    PRICE_MODEL_PATH,
    RECOMMENDER_PATH,
    train_price_model,
    train_recommender_from_items,
)


class MLPredictor:
    """Pure ML inference & model management (decoupled from web/database layer)."""

    def __init__(self) -> None:
        self._price_model = None
        self._recommender = None

    def ensure_models(self, active_product_items: list[tuple[int, str]] | None = None) -> None:
        if not PRICE_MODEL_PATH.exists():
            train_price_model()
        if not RECOMMENDER_PATH.exists() and active_product_items is not None:
            train_recommender_from_items(active_product_items)
        self.reload_models()

    def reload_models(self) -> None:
        if PRICE_MODEL_PATH.exists():
            self._price_model = joblib.load(PRICE_MODEL_PATH)
        if RECOMMENDER_PATH.exists():
            self._recommender = joblib.load(RECOMMENDER_PATH)

    def refresh_recommender(self, active_product_items: list[tuple[int, str]]) -> None:
        train_recommender_from_items(active_product_items)
        self._recommender = joblib.load(RECOMMENDER_PATH)

    def predict_price(self, category: str, condition: str, brand_tier: str, title: str) -> dict:
        if self._price_model is None:
            if not PRICE_MODEL_PATH.exists():
                train_price_model()
            self._price_model = joblib.load(PRICE_MODEL_PATH)

        features = np.array([[category, condition, brand_tier, title or category]], dtype=object)
        predicted = float(self._price_model.predict(features)[0])
        suggested = round(predicted, 2)
        return {
            "suggested_price": suggested,
            "price_min": round(suggested * 0.85, 2),
            "price_max": round(suggested * 1.15, 2),
            "model": "RandomForestRegressor",
        }

    def smart_search(self, query: str, limit: int = 12) -> list[tuple[int, float]]:
        if self._recommender is None:
            self.reload_models()
        if not self._recommender or self._recommender["matrix"] is None or not query.strip():
            return []

        vectorizer = self._recommender["vectorizer"]
        matrix = self._recommender["matrix"]
        product_ids = self._recommender["product_ids"]

        q_vec = vectorizer.transform([query])
        scores = cosine_similarity(q_vec, matrix).flatten()
        ranked_idx = np.argsort(scores)[::-1]

        results: list[tuple[int, float]] = []
        for idx in ranked_idx:
            score = float(scores[idx])
            if score > 0.01:
                results.append((product_ids[idx], round(score, 4)))
            if len(results) >= limit:
                break
        return results

    def similar_products(self, product_id: int, limit: int = 4) -> list[tuple[int, float]]:
        if self._recommender is None:
            self.reload_models()
        if not self._recommender or self._recommender["matrix"] is None:
            return []

        product_ids = self._recommender["product_ids"]
        if product_id not in product_ids:
            return []

        idx = product_ids.index(product_id)
        matrix = self._recommender["matrix"]
        scores = cosine_similarity(matrix[idx], matrix).flatten()
        ranked_idx = np.argsort(scores)[::-1]

        results: list[tuple[int, float]] = []
        for i in ranked_idx:
            pid = product_ids[i]
            if pid == product_id:
                continue
            results.append((pid, round(float(scores[i]), 4)))
            if len(results) >= limit:
                break
        return results

    def recommend_for_bought(
        self,
        bought_ids: list[int],
        fallback_ids: list[int],
        limit: int = 6,
    ) -> list[tuple[int, float, str]]:
        if self._recommender is None:
            self.reload_models()
        if not self._recommender or self._recommender["matrix"] is None:
            return [(pid, 1.0, "Popular pick") for pid in fallback_ids[:limit]]

        product_ids = self._recommender["product_ids"]
        matrix = self._recommender["matrix"]
        valid_bought = [pid for pid in bought_ids if pid in product_ids]

        if valid_bought:
            indices = [product_ids.index(pid) for pid in valid_bought]
            user_profile = np.asarray(matrix[indices].mean(axis=0))
            scores = cosine_similarity(user_profile, matrix).flatten()
            ranked_idx = np.argsort(scores)[::-1]
            results: list[tuple[int, float, str]] = []
            for i in ranked_idx:
                pid = product_ids[i]
                if pid in valid_bought:
                    continue
                results.append((pid, round(float(scores[i]), 4), "Based on your order history"))
                if len(results) >= limit:
                    break
            if results:
                return results

        return [(pid, 1.0, "Popular pick") for pid in fallback_ids[:limit]]


ml_predictor = MLPredictor()
