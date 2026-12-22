"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";

export function Navbar() {
  const { user, cart, notifications, logout } = useApp();
  const [query, setQuery] = useState("");
  const [showNotifs, setShowNotifs] = useState(false);
  const router = useRouter();

  const totalItems = cart.reduce((acc, c) => acc + c.quantity, 0);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/?q=${encodeURIComponent(trimmed)}` : "/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            AI
          </span>
          ShopAI
        </Link>

        <form onSubmit={handleSearch} className="hidden flex-1 max-w-md md:flex">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Smart AI search (e.g. wireless noise cancelling)..."
            className="w-full rounded-l-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-r-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Search
          </button>
        </form>

        <nav className="flex items-center gap-3 text-sm font-medium">
          <Link href="/orders" className="text-slate-700 hover:text-indigo-600">
            Orders
          </Link>
          <Link href="/messages" className="text-slate-700 hover:text-indigo-600">
            Messages
          </Link>

          {user?.role === "seller" && (
            <Link href="/seller" className="text-indigo-600 hover:text-indigo-700">
              Seller Hub
            </Link>
          )}
          {user?.role === "admin" && (
            <Link href="/admin" className="text-indigo-600 hover:text-indigo-700">
              Admin
            </Link>
          )}

          <Link
            href="/cart"
            className="relative rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
          >
            Cart
            {totalItems > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center rounded-full bg-indigo-600 px-1.5 py-0.5 text-xs font-bold text-white">
                {totalItems}
              </span>
            )}
          </Link>

          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifs((s) => !s)}
                className="relative rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
                aria-label="Notifications"
              >
                Bell
                {unreadCount > 0 && (
                  <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-0.5 text-xs text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Notifications
                  </p>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500">No notifications yet.</p>
                  ) : (
                    <ul className="max-h-60 space-y-2 overflow-y-auto">
                      {notifications.slice(0, 6).map((n) => (
                        <li key={n.id} className="rounded-lg bg-slate-50 p-2 text-xs">
                          <p className="font-semibold text-slate-800">{n.title}</p>
                          <p className="text-slate-600">{n.body}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-slate-500 sm:inline">
                {user.full_name} ({user.role})
              </span>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700 hover:bg-slate-200"
              >
                Logout
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-white hover:bg-slate-800"
            >
              Sign In
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
