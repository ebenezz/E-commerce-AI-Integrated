"use client";

import React from "react";
import Link from "next/link";
import { Product } from "@/lib/api";
import { useApp } from "@/context/AppContext";

export function ProductCard({ product, badge }: { product: Product; badge?: string }) {
  const { addToCart } = useApp();

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md">
      <Link href={`/products/${product.id}`} className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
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
          <span className="absolute left-2 top-2 rounded-full bg-indigo-600/90 px-2.5 py-0.5 text-xs font-medium text-white">
            {badge}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
          <span>{product.category}</span>
          {product.avg_rating ? (
            <span className="font-medium text-amber-600">
              ★ {product.avg_rating} ({product.review_count})
            </span>
          ) : (
            <span>New</span>
          )}
        </div>

        <Link href={`/products/${product.id}`} className="line-clamp-1 font-semibold text-slate-900 hover:text-indigo-600">
          {product.title}
        </Link>
        <p className="mt-1 line-clamp-2 text-xs text-slate-600">{product.description}</p>

        <div className="mt-auto flex items-center justify-between pt-4">
          <span className="text-lg font-bold text-slate-900">${product.price.toFixed(2)}</span>
          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => addToCart(product, 1)}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
          >
            {product.stock > 0 ? "Add to Cart" : "Out of Stock"}
          </button>
        </div>
      </div>
    </div>
  );
}
