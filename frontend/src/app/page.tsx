"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch, Product, Recommendation } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { ProductCard } from "@/components/ProductCard";

const CATEGORIES = [
  "All",
  "Electronics",
  "Fashion",
  "Home & Living",
  "Sports & Outdoors",
  "Books",
  "Services",
];

function StorefrontContent() {
  const { token } = useApp();
  const searchParams = useSearchParams();
  const q = searchParams.get("q") || "";

  const [category, setCategory] = useState("All");
  const [products, setProducts] = useState<Product[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const loadProducts = q
      ? apiFetch<Product[]>(`/api/products/search/smart?q=${encodeURIComponent(q)}`)
      : apiFetch<Product[]>(
          `/api/products${category !== "All" ? `?category=${encodeURIComponent(category)}` : ""}`
        );

    loadProducts
      .then((data) => setProducts(data))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [category, q]);

  useEffect(() => {
    if (q) return;
    apiFetch<Recommendation[]>("/api/ml/recommend?limit=4", {}, token)
      .then((data) => setRecommendations(data))
      .catch(() => setRecommendations([]));
  }, [token, q]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-10">
      {/* Hero */}
      <section className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-10 text-white shadow-sm">
        <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
          AI-Powered Marketplace MVP
        </span>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">
          Discover Smarter. Buy &amp; Sell Faster.
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-100 sm:text-base">
          Powered by custom ML recommendations, smart semantic search, AI seller listing tools, and Stripe Checkout.
        </p>
      </section>

      {/* Personalized Recommendations */}
      {!q && recommendations.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Recommended for You</h2>
              <p className="text-xs text-slate-500">Powered by our TF-IDF ML Recommendation Engine</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recommendations.map((rec) => (
              <ProductCard key={rec.product.id} product={rec.product} badge={rec.reason} />
            ))}
          </div>
        </section>
      )}

      {/* Catalog / Search Results */}
      <section>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-slate-900">
            {q ? `Smart Search Results for "${q}"` : "Browse Marketplace"}
          </h2>

          {!q && (
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    category === cat
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-72 animate-pulse rounded-xl bg-slate-200" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
            No products found. Try another search or category.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading marketplace...</div>}>
      <StorefrontContent />
    </Suspense>
  );
}
