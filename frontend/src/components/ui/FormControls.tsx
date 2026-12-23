"use client";

import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className = "", ...props }: InputProps) {
  return (
    <div className="w-full">
      {label && <label className="mb-1 block text-xs font-semibold text-slate-700">{label}</label>}
      <input
        className={`w-full rounded-xl border px-3.5 py-2 text-sm transition focus:outline-none ${
          error
            ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
            : "border-slate-200 bg-white focus:border-[#5B21B6]"
        } ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, className = "", ...props }: TextareaProps) {
  return (
    <div className="w-full">
      {label && <label className="mb-1 block text-xs font-semibold text-slate-700">{label}</label>}
      <textarea
        className={`w-full rounded-xl border px-3.5 py-2 text-sm transition focus:outline-none ${
          error
            ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
            : "border-slate-200 bg-white focus:border-[#5B21B6]"
        } ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}
