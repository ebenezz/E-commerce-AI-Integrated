"use client";

import React, { useState } from "react";

export function StarRating({
  value,
  onChange,
  size = "md",
}: Readonly<{
  value: number;
  onChange?: (rating: number) => void;
  size?: "sm" | "md" | "lg";
}>) {
  const [hovered, setHovered] = useState<number | null>(null);
  const display = hovered ?? value;
  const sizeCls = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-7 w-7" : "h-5 w-5";

  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= display;
        return (
          <button
            key={star}
            type="button"
            disabled={!onChange}
            onClick={() => onChange?.(star)}
            onMouseEnter={() => onChange && setHovered(star)}
            onMouseLeave={() => onChange && setHovered(null)}
            aria-label={`${star} star${star > 1 ? "s" : ""}`}
            className={`${onChange ? "cursor-pointer transition hover:scale-110" : "cursor-default"}`}
          >
            <svg
              className={`${sizeCls} ${filled ? "text-amber-400" : "text-slate-200"}`}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2.5l2.93 5.94 6.56.95-4.74 4.62 1.12 6.53L12 17.45l-5.87 3.09 1.12-6.53L2.51 9.39l6.56-.95L12 2.5z" />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
