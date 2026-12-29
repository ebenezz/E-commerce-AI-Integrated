"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, Review } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Button, Card, StarRating } from "@/components/ui";

export default function MyReviewsPage() {
  const { user, token, ready } = useApp();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    if (!token) {
      setLoading(false);
      return;
    }
    apiFetch<Review[]>("/api/reviews/mine", {}, token)
      .then(setReviews)
      .catch(() => setReviews([]))
      .finally(() => setLoading(false));
  }, [ready, token]);

  if (!ready || loading) return <div className="w-full p-8 text-slate-500">Loading your reviews...</div>;

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to view your reviews</h1>
        <Link href="/login" className="mt-4 inline-block">
          <Button>Sign In</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 space-y-6 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Reviews</h1>
          <p className="text-xs text-slate-500">
            {reviews.length} {reviews.length === 1 ? "review" : "reviews"} submitted
          </p>
        </div>
        <Link href="/marketplace">
          <Button variant="outline" size="sm">Browse Marketplace</Button>
        </Link>
      </div>

      {reviews.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          You haven&apos;t reviewed any products yet.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {reviews.map((r) => (
            <Card key={r.id} className="flex flex-col gap-3 p-4">
              <div className="flex items-center gap-3">
                {r.product_image ? (
                  <img
                    src={r.product_image}
                    alt={r.product_title || "Product"}
                    className="h-12 w-12 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-[10px] text-slate-400">
                    Item
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${r.product_id}`}
                    className="block truncate text-sm font-bold text-slate-900 hover:text-[#5B21B6]"
                  >
                    {r.product_title || `Product #${r.product_id}`}
                  </Link>
                  <StarRating value={r.rating} size="sm" />
                </div>
              </div>

              {r.comment ? (
                <p className="text-sm text-slate-700">{r.comment}</p>
              ) : (
                <p className="text-xs italic text-slate-400">Rating only (no comment)</p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
