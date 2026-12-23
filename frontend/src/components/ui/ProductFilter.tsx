"use client";

import React from "react";
import { Dropdown } from "./Dropdown";
import { FilterIcon } from "./Icons";

export function ProductFilter({
  categories,
  category,
  onCategoryChange,
  sortBy,
  onSortChange,
  minPrice,
  maxPrice,
  onPriceChange,
  onReset,
}: {
  categories: string[];
  category: string;
  onCategoryChange: (cat: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  minPrice: string;
  maxPrice: string;
  onPriceChange: (min: string, max: string) => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
          <FilterIcon className="h-3.5 w-3.5" />
          Filter
        </span>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onCategoryChange(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              category === cat
                ? "bg-[#5B21B6] text-white shadow-sm"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#5B21B6]/40 hover:bg-white"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5 text-xs">
          <input
            type="number"
            min="0"
            placeholder="Min $"
            value={minPrice}
            onChange={(e) => onPriceChange(e.target.value, maxPrice)}
            className="w-20 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
          />
          <span className="text-slate-400">–</span>
          <input
            type="number"
            min="0"
            placeholder="Max $"
            value={maxPrice}
            onChange={(e) => onPriceChange(minPrice, e.target.value)}
            className="w-20 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
          />
        </div>

        <Dropdown
          value={sortBy}
          onChange={onSortChange}
          options={[
            { label: "Sort: Newest", value: "newest" },
            { label: "Price: Low to High", value: "price_asc" },
            { label: "Price: High to Low", value: "price_desc" },
            { label: "Top Rated", value: "rating" },
          ]}
        />

        {(category !== "All" || minPrice || maxPrice || sortBy !== "newest") && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-[#5B21B6] hover:underline"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
