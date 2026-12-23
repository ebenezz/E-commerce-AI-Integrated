"use client";

import React from "react";
import Link from "next/link";

export interface SidebarItem {
  id: string;
  label: string;
  badge?: string | number;
}

export function DashboardShell({
  portalTitle,
  portalSubtitle,
  items,
  activeId,
  onSelect,
  headerAction,
  children,
}: {
  portalTitle: string;
  portalSubtitle: string;
  items: SidebarItem[];
  activeId: string;
  onSelect: (id: string) => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[calc(100vh-65px)] w-full flex-col lg:flex-row">
      {/* Left Sidebar */}
      <aside className="w-full shrink-0 bg-[#0B0F19] text-white lg:w-64 lg:border-r lg:border-slate-800">
        <div className="flex flex-col justify-between p-5 lg:sticky lg:top-16 lg:h-[calc(100vh-65px)]">
          <div className="space-y-6">
            <div>
              <span className="inline-block rounded-full bg-[#5B21B6]/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-violet-300">
                {portalSubtitle}
              </span>
              <h2 className="mt-2 text-lg font-extrabold tracking-tight text-white">
                {portalTitle}
              </h2>
            </div>

            <nav className="flex flex-nowrap gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:pb-0">
              {items.map((item) => {
                const active = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                    className={`flex shrink-0 items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition lg:w-full ${
                      active
                        ? "bg-[#5B21B6] text-white shadow-sm"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          active ? "bg-white/20 text-white" : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-6 hidden border-t border-slate-800 pt-4 lg:block">
            <Link
              href="/"
              className="block rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white transition"
            >
              ← Back to Storefront
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 bg-slate-50 px-4 py-7 sm:px-8 lg:px-10">
        {headerAction && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">
                {items.find((i) => i.id === activeId)?.label || portalTitle}
              </h1>
            </div>
            {headerAction}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
