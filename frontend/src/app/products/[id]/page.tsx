"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch, Product, Review } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { ProductCard } from "@/components/ProductCard";

function ProductDetailContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, token, addToCart } = useApp();

  const [product, setProduct] = useState<Product | null>(null);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  const [translated, setTranslated] = useState<{ title: string; description: string; lang: string } | null>(null);
  const [translating, setTranslating] = useState(false);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [chatText, setChatText] = useState("");
  const [chatSent, setChatSent] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch<Product>(`/api/products/${id}`),
      apiFetch<Product[]>(`/api/products/${id}/similar?limit=4`),
      apiFetch<Review[]>(`/api/products/${id}/reviews`),
    ])
      .then(([p, sim, rev]) => {
        setProduct(p);
        setSimilar(sim);
        setReviews(rev);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleTranslate = async (lang: string) => {
    if (!product) return;
    setTranslating(true);
    try {
      const res = await apiFetch<{ title: string; description: string; target_language: string }>(
        "/api/ai/translate",
        {
          method: "POST",
          body: JSON.stringify({
            title: product.title,
            description: product.description,
            target_language: lang,
          }),
        }
      );
      setTranslated({ title: res.title, description: res.description, lang: res.target_language });
    } finally {
      setTranslating(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      router.push("/login");
      return;
    }
    const created = await apiFetch<Review>(
      `/api/products/${id}/reviews`,
      {
        method: "POST",
        body: JSON.stringify({ rating, comment }),
      },
      token
    );
    setReviews((prev) => [created, ...prev]);
    setComment("");
  };

  const handleAskSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !product) {
      router.push("/login");
      return;
    }
    await apiFetch(
      "/api/messages",
      {
        method: "POST",
        body: JSON.stringify({
          receiver_id: product.seller_id,
          product_id: product.id,
          content: chatText,
        }),
      },
      token
    );
    setChatText("");
    setChatSent(true);
  };

  if (loading) return <div className="mx-auto max-w-6xl p-8 text-slate-500">Loading product...</div>;
  if (!product) return <div className="mx-auto max-w-6xl p-8 text-rose-600">Product not found.</div>;

  return (
    <div className="w-full px-4 py-8 space-y-12 sm:px-8 lg:px-12">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {product.image_url ? (
            <img src={product.image_url} alt={product.title} className="h-96 w-full object-cover" />
          ) : (
            <div className="flex h-96 items-center justify-center text-slate-400">No Image</div>
          )}
        </div>

        <div className="flex flex-col space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5B21B6]">
            <span>{product.category}</span>
            <span>•</span>
            <span>{product.condition.replace("_", " ")}</span>
            {product.seller_name && (
              <>
                <span>•</span>
                <span className="text-slate-500">Sold by {product.seller_name}</span>
              </>
            )}
          </div>

          <h1 className="text-3xl font-bold text-slate-900">
            {translated ? translated.title : product.title}
          </h1>

          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold text-slate-900">${product.price.toFixed(2)}</span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-slate-700">
            {translated ? translated.description : product.description}
          </p>

          {/* AI Auto-Translation Bar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-slate-500">AI Translate:</span>
            {["Amharic", "Spanish", "French", "Arabic"].map((lang) => (
              <button
                key={lang}
                type="button"
                disabled={translating}
                onClick={() => handleTranslate(lang)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {lang}
              </button>
            ))}
            {translated && (
              <button
                type="button"
                onClick={() => setTranslated(null)}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => addToCart(product, 1)}
              className="flex-1 rounded-full bg-[#5B21B6] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4C1D95] disabled:bg-slate-300 transition"
            >
              Add to Cart
            </button>
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => {
                addToCart(product, 1);
                router.push("/cart");
              }}
              className="rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
            >
              Buy Now
            </button>
          </div>

          {/* Ask Seller */}
          <form onSubmit={handleAskSeller} className="mt-4 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-700">Message Seller</p>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Ask about warranty, delivery, or specs..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Send
              </button>
            </div>
            {chatSent && (
              <p className="text-xs font-medium text-emerald-600">Message sent to seller!</p>
            )}
          </form>
        </div>
      </div>

      {/* Reviews */}
      <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div>
          <h2 className="mb-4 text-xl font-bold text-slate-900">Customer Reviews ({reviews.length})</h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500">No reviews yet. Be the first to review!</p>
          ) : (
            <div className="space-y-3">
              {reviews.map((r) => (
                <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{r.buyer_name}</span>
                    <span className="font-bold text-amber-600">{"★".repeat(r.rating)}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleReviewSubmit} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit">
          <h3 className="text-base font-bold text-slate-900">Write a Review</h3>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Rating</label>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} Stars
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Comment</label>
            <textarea
              required
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={user ? "Share your experience..." : "Sign in to leave a review"}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-full bg-[#5B21B6] px-5 py-2 text-sm font-semibold text-white hover:bg-[#4C1D95]"
          >
            Submit Review
          </button>
        </form>
      </section>

      {/* Similar Products */}
      {similar.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-slate-900">Similar Products (ML)</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-8 text-slate-500">Loading product...</div>}>
      <ProductDetailContent />
    </Suspense>
  );
}
