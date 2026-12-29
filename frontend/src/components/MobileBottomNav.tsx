"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { CartIcon, SearchIcon } from "@/components/ui";

function MobileBottomNavContent() {
  const pathname = usePathname();
  const { user, cart } = useApp();
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/seller")) {
    return null;
  }
  const totalItems = cart.reduce((acc, c) => acc + c.quantity, 0);

  const navItems = user
    ? [
        {
          href: "/",
          label: "Home",
          active: pathname === "/",
          icon: (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
            </svg>
          ),
        },
        {
          href: "/orders",
          label: "Orders",
          active: pathname?.startsWith("/orders"),
          icon: (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          ),
        },
        {
          href: "/cart",
          label: "Cart",
          active: pathname?.startsWith("/cart"),
          badge: totalItems,
          icon: <CartIcon className="h-5 w-5" />,
        },
        {
          href: "/messages",
          label: "Chat",
          active: pathname?.startsWith("/messages"),
          icon: (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8m-8 4h5m-9 6l1.5-4.5A8 8 0 1120 12a8 8 0 01-8 8c-1.5 0-2.9-.4-4-1.1L4 20z" />
            </svg>
          ),
        },
        {
          href: "/reviews",
          label: "Reviews",
          active: pathname?.startsWith("/reviews"),
          icon: (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
            </svg>
          ),
        },
      ]
    : [
        {
          href: "/",
          label: "Home",
          active: pathname === "/",
          icon: (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
            </svg>
          ),
        },
        {
          href: "/marketplace",
          label: "Shop",
          active: pathname?.startsWith("/marketplace"),
          icon: <SearchIcon className="h-5 w-5" />,
        },
        {
          href: "/login",
          label: "Sign In",
          active: pathname?.startsWith("/login"),
          icon: (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          ),
        },
      ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
      <div className={`grid ${user ? "grid-cols-5" : "grid-cols-3"} py-1.5`}>
        {navItems.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold transition ${
              item.active ? "text-[#5B21B6]" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <div className="relative">
              {item.icon}
              {"badge" in item && item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#5B21B6] px-1 text-[9px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </div>
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function MobileBottomNav() {
  return (
    <Suspense fallback={null}>
      <MobileBottomNavContent />
    </Suspense>
  );
}
