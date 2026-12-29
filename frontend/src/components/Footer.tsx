"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/context/AppContext";

function FooterContent() {
  const pathname = usePathname();
  const { user } = useApp();
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/seller")) {
    return null;
  }

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="grid w-full grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 sm:px-8 md:grid-cols-4 lg:px-12">
        <div>
          <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#5B21B6] to-[#4F46E5] text-xs font-extrabold text-white">
              AI
            </span>
            ShopAI
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Better. Faster. Smarter. AI-powered multi-vendor marketplace with ML recommendations and Stripe Checkout.
          </p>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-900">Quick Links</p>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            <li><Link href="/marketplace" className="hover:text-[#5B21B6]">Marketplace</Link></li>
            {user && (
              <>
                <li><Link href="/orders" className="hover:text-[#5B21B6]">Order Tracking</Link></li>
                <li><Link href="/messages" className="hover:text-[#5B21B6]">Buyer–Seller Chat</Link></li>
              </>
            )}
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-900">Account</p>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            {user ? (
              <>
                <li><Link href="/profile" className="hover:text-[#5B21B6]">Profile &amp; Security</Link></li>
                <li><Link href="/reviews" className="hover:text-[#5B21B6]">My Reviews</Link></li>
              </>
            ) : (
              <li><Link href="/login" className="hover:text-[#5B21B6]">Sign In / Register</Link></li>
            )}
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-900">Payments</p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-700">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1">Stripe</span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1">VISA</span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1">Mastercard</span>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
        © 2026 ShopAI Marketplace. All rights reserved.
      </div>
    </footer>
  );
}

export function Footer() {
  return (
    <Suspense fallback={null}>
      <FooterContent />
    </Suspense>
  );
}
