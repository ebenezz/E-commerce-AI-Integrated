"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "./Icons";

export interface DropdownOption {
  label: string;
  value: string;
}

export function Dropdown({
  label,
  value,
  options,
  onChange,
  placeholder = "Select...",
  fullWidth = false,
  className = "",
}: Readonly<{
  label?: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  fullWidth?: boolean;
  className?: string;
}>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerOutside = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerOutside);
    return () => document.removeEventListener("pointerdown", onPointerOutside);
  }, []);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={ref} className={`relative ${fullWidth ? "w-full" : "inline-block"} text-left ${className}`}>
      {label && (
        <span className="mb-1 block text-xs font-semibold text-slate-700">{label}</span>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center justify-between gap-2 border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#5B21B6]/50 hover:bg-slate-50 transition ${
          fullWidth ? "rounded-xl" : "rounded-full"
        }`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDownIcon className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 min-w-[160px] max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 shadow-xl">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`block w-full px-4 py-2 text-left text-xs font-medium transition ${
                opt.value === value
                  ? "bg-violet-50 font-semibold text-[#5B21B6]"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
