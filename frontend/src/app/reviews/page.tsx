"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch, Review } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Button, Card, Dropdown, SearchIcon, StarRating } from "@/components/ui";

export default function MyReviewsPage() {
  const { user, token, ready } = useApp();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [search, setSearch] = useState("");
  const [starFilter, setStarFilter] = useState("all");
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

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (starFilter !== "all" && r.rating !== Number(starFilter)) return false;
      if (
        q &&
        !(r.product_title || "").toLowerCase().includes(q) &&
        !r.comment.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reviews, search, starFilter]);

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
            {filteredReviews.length} {filteredReviews.length === 1 ? "review" : "reviews"} found
          </p>
        </div>
        <Link href="/marketplace">
          <Button variant="outline" size="sm">Browse Marketplace</Button>
        </Link>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product or comment..."
            className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
          />
        </div>
        <Dropdown
          value={starFilter}
          onChange={setStarFilter}
          options={[
            { label: "All Ratings", value: "all" },
            { label: "5 Stars", value: "5" },
            { label: "4 Stars", value: "4" },
            { label: "3 Stars", value: "3" },
            { label: "2 Stars", value: "2" },
            { label: "1 Star", value: "1" },
          ]}
        />
      </div>

      {filteredReviews.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          No matching reviews found.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredReviews.map((r) => (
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
