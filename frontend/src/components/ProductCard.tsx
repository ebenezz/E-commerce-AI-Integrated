"use client";

import React from "react";
import Link from "next/link";
import { Product } from "@/lib/api";
import { useApp } from "@/context/AppContext";

export function ProductCard({ product, badge }: { product: Product; badge?: string }) {
  const { addToCart } = useApp();

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
      <Link
        href={`/products/${product.id}`}
        className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100"
      >
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">No Image</div>
        )}
        {badge && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-[#5B21B6] px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm">
            {badge}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col pt-3">
        <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
          <span className="uppercase tracking-wide text-[#5B21B6]">{product.category}</span>
          {product.avg_rating ? (
            <span className="font-semibold text-amber-500">
              ★ {product.avg_rating} <span className="text-slate-400">({product.review_count})</span>
            </span>
          ) : (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">New</span>
          )}
        </div>

        <Link
          href={`/products/${product.id}`}
          className="line-clamp-1 text-sm font-bold text-slate-900 hover:text-[#5B21B6] transition"
        >
          {product.title}
        </Link>
        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{product.description}</p>

        <div className="mt-auto pt-3 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-lg font-extrabold text-slate-900">${product.price.toFixed(2)}</span>
            <span className="text-[11px] text-slate-400">{product.stock} in stock</span>
          </div>
          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => addToCart(product, 1)}
            className="w-full rounded-full bg-[#5B21B6] py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#4C1D95] disabled:bg-slate-200 disabled:text-slate-400 transition"
          >
            {product.stock > 0 ? "Add to Cart" : "Out of Stock"}
          </button>
        </div>
      </div>
    </div>
  );
}
