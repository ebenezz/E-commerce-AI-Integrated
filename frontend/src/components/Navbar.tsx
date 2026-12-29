"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { BellIcon, Button, CartIcon, SearchIcon } from "@/components/ui";

function NavbarContent() {
  const pathname = usePathname();
  const isPortal = pathname?.startsWith("/admin") || pathname?.startsWith("/seller");
  const { user, cart, notifications, logout, markNotificationRead, markAllNotificationsRead } = useApp();
  const [query, setQuery] = useState("");
  const [showNotifs, setShowNotifs] = useState(false);
  const notifsRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!showNotifs) return;
    const onPointerOutside = (e: PointerEvent) => {
      if (notifsRef.current && !notifsRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener("pointerdown", onPointerOutside);
    return () => document.removeEventListener("pointerdown", onPointerOutside);
  }, [showNotifs]);

  const totalItems = cart.reduce((acc, c) => acc + c.quantity, 0);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/marketplace?q=${encodeURIComponent(trimmed)}` : "/marketplace");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="flex w-full items-center justify-between gap-4 px-4 py-3.5 sm:px-8 lg:px-12">
        <div className="flex items-center gap-6">
          <Link
            href={user?.role === "admin" ? "/admin" : user?.role === "seller" ? "/seller" : "/"}
            className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#5B21B6] to-[#4F46E5] text-xs font-extrabold text-white shadow-sm">
              AI
            </span>
            <span>ShopAI</span>
          </Link>

          {!isPortal && (
            <div className="hidden items-center gap-5 text-sm font-medium text-slate-600 lg:flex">
              <Link href="/" className="hover:text-[#5B21B6] transition">Home</Link>
              <Link href="/marketplace" className="hover:text-[#5B21B6] transition">Marketplace</Link>
              <Link href="/orders" className="hover:text-[#5B21B6] transition">Orders</Link>
              {user && (
                <Link href="/reviews" className="hover:text-[#5B21B6] transition">My Reviews</Link>
              )}
              <Link href="/messages" className="hover:text-[#5B21B6] transition">Messages</Link>
              {user?.role === "seller" && (
                <Link href="/seller" className="font-semibold text-[#5B21B6] hover:text-[#4C1D95]">
                  Seller Hub
                </Link>
              )}
              {user?.role === "admin" && (
                <Link href="/admin" className="font-semibold text-[#5B21B6] hover:text-[#4C1D95]">
                  Admin
                </Link>
              )}
            </div>
          )}
        </div>

        {!isPortal && (
          <form onSubmit={handleSearch} className="hidden flex-1 max-w-md md:flex">
            <div className="relative flex w-full">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Smart AI search (e.g. wireless headphones)..."
                className="w-full rounded-l-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-r-full bg-[#5B21B6] px-5 py-2 text-sm font-semibold text-white hover:bg-[#4C1D95] transition"
              >
                Search
              </button>
            </div>
          </form>
        )}

        <nav className="flex items-center gap-2.5 text-sm font-medium">
          {!isPortal && user && (
            <Link
              href="/cart"
              className="relative hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-slate-700 hover:border-[#5B21B6]/40 hover:bg-slate-50 transition md:flex"
            >
              <CartIcon className="h-4 w-4 text-slate-600" />
              <span>Cart</span>
              {totalItems > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#5B21B6] px-1.5 text-[11px] font-bold text-white">
                  {totalItems}
                </span>
              )}
            </Link>
          )}

          {user && (
            <div ref={notifsRef} className="relative">
              <button
                type="button"
                onClick={() => setShowNotifs((s) => !s)}
                className="relative flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50 transition"
                aria-label="Notifications"
              >
                <BellIcon className="h-4 w-4 text-slate-600" />
                {unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl">
                  <div className="mb-2.5 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Notifications
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-semibold text-[#5B21B6] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500">No notifications yet.</p>
                  ) : (
                    <ul className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.slice(0, 8).map((n) => (
                        <li
                          key={n.id}
                          className={`rounded-xl p-2.5 text-xs transition ${
                            n.is_read ? "bg-slate-50" : "border border-violet-200 bg-violet-50/70"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-800">{n.title}</p>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n.id)}
                                className="shrink-0 text-[10px] font-bold text-[#5B21B6] hover:underline"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-600">{n.body}</p>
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
              {user.role === "buyer" ? (
                <Link
                  href="/profile"
                  className="hidden rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-[#5B21B6] hover:bg-violet-100 transition sm:inline"
                >
                  {user.full_name}
                </Link>
              ) : (
                <span className="hidden rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-[#5B21B6] sm:inline">
                  {user.full_name}
                </span>
              )}
              <Button variant="outline" size="sm" onClick={logout}>
                Logout
              </Button>
            </div>
          ) : (
            <Link href="/login">
              <Button size="sm">Sign In</Button>
            </Link>
          )}
        </nav>
      </div>

      {/* Mobile Search Bar */}
      {!isPortal && (
        <form onSubmit={handleSearch} className="border-t border-slate-100 px-4 py-2.5 md:hidden">
          <div className="relative flex w-full">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Smart AI search..."
              className="w-full rounded-l-full border border-slate-200 bg-slate-50 py-1.5 pl-10 pr-3 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-r-full bg-[#5B21B6] px-4 py-1.5 text-xs font-semibold text-white"
            >
              Search
            </button>
          </div>
        </form>
      )}
    </header>
  );
}

export function Navbar() {
  return (
    <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-white" />}>
      <NavbarContent />
    </Suspense>
  );
}
