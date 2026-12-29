"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, Product } from "@/lib/api";
import { ProductCard } from "@/components/ProductCard";
import { Pagination, ProductFilter } from "@/components/ui";

const CATEGORIES = [
  "All",
  "Electronics",
  "Fashion",
  "Home & Living",
  "Sports & Outdoors",
  "Books",
  "Services",
];

const PAGE_SIZE = 10;

function MarketplaceContent() {
  const searchParams = useSearchParams();
  const q = searchParams.get("q") || "";
  const initialCategory = searchParams.get("category") || "All";

  const [category, setCategory] = useState(initialCategory);
  const [sortBy, setSortBy] = useState("newest");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setPage(1);
    let url = `/api/products?limit=100`;
    if (category !== "All") url += `&category=${encodeURIComponent(category)}`;
    if (minPrice) url += `&min_price=${encodeURIComponent(minPrice)}`;
    if (maxPrice) url += `&max_price=${encodeURIComponent(maxPrice)}`;

    const loadProducts = q
      ? apiFetch<Product[]>(`/api/products/search/smart?q=${encodeURIComponent(q)}&limit=40`)
      : apiFetch<Product[]>(url);

    loadProducts
      .then((data) => setProducts(data))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [category, minPrice, maxPrice, q]);

  const sortedProducts = useMemo(() => {
    const copy = [...products];
    if (sortBy === "price_asc") copy.sort((a, b) => a.price - b.price);
    else if (sortBy === "price_desc") copy.sort((a, b) => b.price - a.price);
    else if (sortBy === "rating") copy.sort((a, b) => (b.avg_rating || 0) - (a.avg_rating || 0));
    return copy;
  }, [products, sortBy]);

  const totalPages = Math.max(1, Math.ceil(sortedProducts.length / PAGE_SIZE));
  const paginatedProducts = sortedProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="w-full px-4 py-8 space-y-6 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {q ? `Smart Search Results for "${q}"` : "Browse Marketplace"}
          </h1>
          <p className="text-xs text-slate-500">
            {sortedProducts.length} {sortedProducts.length === 1 ? "item" : "items"} available
          </p>
        </div>

        {q && (
          <Link href="/marketplace" className="text-xs font-semibold text-[#5B21B6] hover:underline">
            Clear search ×
          </Link>
        )}
      </div>

      {!q && (
        <ProductFilter
          categories={CATEGORIES}
          category={category}
          onCategoryChange={(c) => {
            setCategory(c);
            setPage(1);
          }}
          sortBy={sortBy}
          onSortChange={setSortBy}
          minPrice={minPrice}
          maxPrice={maxPrice}
          onPriceChange={(min, max) => {
            setMinPrice(min);
            setMaxPrice(max);
            setPage(1);
          }}
          onReset={() => {
            setCategory("All");
            setMinPrice("");
            setMaxPrice("");
            setSortBy("newest");
            setPage(1);
          }}
        />
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-72 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : paginatedProducts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          No products found. Try adjusting your filters or search query.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {paginatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

export default function MarketplacePage() {
  return (
    <Suspense fallback={<div className="w-full p-8 text-slate-500">Loading marketplace...</div>}>
      <MarketplaceContent />
    </Suspense>
  );
}
