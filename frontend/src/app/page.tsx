"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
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

  const featured = recommendations[0]?.product || products[0];

  return (
    <div className="w-full px-4 py-6 space-y-10 sm:px-8 lg:px-12">
      {/* TechNova-style Midnight-Violet Hero Banner */}
      {!q && (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B0F19] via-[#1E1B4B] to-[#5B21B6] px-6 py-10 text-white shadow-lg sm:px-12 sm:py-14">
          <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-2">
            <div className="space-y-4">
              <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-violet-200 backdrop-blur">
                New Arrival • AI Curated
              </span>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
                {featured ? featured.title : "Smart Shopping, Reimagined."}
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
                {featured
                  ? featured.description
                  : "Discover products matched to your taste with ML recommendations, semantic search, and instant Stripe checkout."}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href="#catalog"
                  className="rounded-full bg-[#5B21B6] px-6 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-[#4C1D95] transition"
                >
                  Shop Now →
                </a>
                {featured && (
                  <Link
                    href={`/products/${featured.id}`}
                    className="rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition"
                  >
                    View Featured
                  </Link>
                )}
              </div>
            </div>

            {featured?.image_url && (
              <div className="hidden justify-end md:flex">
                <div className="relative h-64 w-80 overflow-hidden rounded-2xl border border-white/15 bg-white/5 shadow-2xl">
                  <img
                    src={featured.image_url}
                    alt={featured.title}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4-Column Trust Strip */}
      {!q && (
        <section className="grid grid-cols-2 gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm md:grid-cols-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-[#5B21B6]">
              ✓
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">Fast Delivery</p>
              <p className="text-[11px] text-slate-500">Tracked order updates</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-[#5B21B6]">
              $
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">Secure Payment</p>
              <p className="text-[11px] text-slate-500">Powered by Stripe</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-[#5B21B6]">
              AI
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">24/7 AI Support</p>
              <p className="text-[11px] text-slate-500">Instant shopping help</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-[#5B21B6]">
              ↺
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">Easy Returns</p>
              <p className="text-[11px] text-slate-500">Buyer protection</p>
            </div>
          </div>
        </section>
      )}

      {/* Personalized Recommendations */}
      {!q && recommendations.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Recommended for You</h2>
              <p className="text-xs text-slate-500">Personalized by our TF-IDF ML Recommendation Model</p>
            </div>
            <a href="#catalog" className="text-xs font-semibold text-[#5B21B6] hover:underline">
              View All →
            </a>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {recommendations.map((rec) => (
              <ProductCard key={rec.product.id} product={rec.product} badge={rec.reason} />
            ))}
          </div>
        </section>
      )}

      {/* Mid-Page Dark Promo Banner */}
      {!q && (
        <section className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#0B0F19] via-[#1E1B4B] to-[#4C1D95] px-8 py-8 text-white sm:flex-row sm:items-center">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-violet-300">
              For Sellers &amp; Creators
            </span>
            <h3 className="mt-1 text-2xl font-extrabold">Better. Faster. Smarter.</h3>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              List products in seconds with AI-generated descriptions and RandomForest price suggestions.
            </p>
          </div>
          <Link
            href="/seller"
            className="rounded-full bg-white px-6 py-2.5 text-xs font-bold text-slate-900 hover:bg-violet-50 transition"
          >
            Open Seller Hub →
          </Link>
        </section>
      )}

      {/* Catalog / Search Results */}
      <section id="catalog">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold text-slate-900">
            {q ? `Smart Search Results for "${q}"` : "Browse Marketplace"}
          </h2>

          {!q && (
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    category === cat
                      ? "bg-[#5B21B6] text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-700 hover:border-[#5B21B6]/40 hover:bg-slate-50"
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
              <div key={n} className="h-72 animate-pulse rounded-2xl bg-slate-200" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
            No products found. Try another search or category.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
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
