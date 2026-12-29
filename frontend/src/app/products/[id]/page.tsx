"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch, Product, Review } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { ProductCard } from "@/components/ProductCard";
import { Button, Dropdown, Input, Textarea } from "@/components/ui";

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

  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [reviewError, setReviewError] = useState("");

  const [chatText, setChatText] = useState("");
  const [chatError, setChatError] = useState("");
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
    if (comment.trim().length < 3) {
      setReviewError("Please write at least 3 characters.");
      return;
    }
    setReviewError("");
    const created = await apiFetch<Review>(
      `/api/products/${id}/reviews`,
      {
        method: "POST",
        body: JSON.stringify({ rating: Number(rating), comment: comment.trim() }),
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
    if (!chatText.trim()) {
      setChatError("Please enter a message for the seller.");
      return;
    }
    setChatError("");
    await apiFetch(
      "/api/messages",
      {
        method: "POST",
        body: JSON.stringify({
          receiver_id: product.seller_id,
          product_id: product.id,
          content: chatText.trim(),
        }),
      },
      token
    );
    setChatText("");
    setChatSent(true);
  };

  if (loading) return <div className="w-full p-8 text-slate-500">Loading product...</div>;
  if (!product) return <div className="w-full p-8 text-rose-600">Product not found.</div>;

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
              <Button
                key={lang}
                type="button"
                size="sm"
                variant="outline"
                disabled={translating}
                onClick={() => handleTranslate(lang)}
              >
                {lang}
              </Button>
            ))}
            {translated && (
              <button
                type="button"
                onClick={() => setTranslated(null)}
                className="text-xs font-medium text-[#5B21B6] hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              size="lg"
              className="flex-1"
              disabled={product.stock <= 0}
              onClick={() => addToCart(product, 1)}
            >
              Add to Cart
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={product.stock <= 0}
              onClick={() => {
                if (addToCart(product, 1)) {
                  router.push("/cart");
                }
              }}
            >
              Buy Now
            </Button>
          </div>

          {/* Ask Seller */}
          <form noValidate onSubmit={handleAskSeller} className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-700">Message Seller</p>
            <div className="flex items-start gap-2">
              <Input
                type="text"
                value={chatText}
                error={chatError}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Ask about warranty, delivery, or specs..."
              />
              <Button type="submit" size="sm">
                Send
              </Button>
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
                <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{r.buyer_name}</span>
                    <span className="font-bold text-amber-500">{"★".repeat(r.rating)}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <form noValidate onSubmit={handleReviewSubmit} className="h-fit rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Write a Review</h3>
          <Dropdown
            label="Rating"
            fullWidth
            value={rating}
            onChange={setRating}
            options={[
              { label: "5 Stars — Excellent", value: "5" },
              { label: "4 Stars — Good", value: "4" },
              { label: "3 Stars — Average", value: "3" },
              { label: "2 Stars — Fair", value: "2" },
              { label: "1 Star — Poor", value: "1" },
            ]}
          />
          <Textarea
            label="Comment"
            rows={3}
            value={comment}
            error={reviewError}
            onChange={(e) => setComment(e.target.value)}
            placeholder={user ? "Share your experience..." : "Sign in to leave a review"}
          />
          <Button type="submit">Submit Review</Button>
        </form>
      </section>

      {/* Similar Products */}
      {similar.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-slate-900">Similar Products (ML)</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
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
    <Suspense fallback={<div className="w-full p-8 text-slate-500">Loading product...</div>}>
      <ProductDetailContent />
    </Suspense>
  );
}
