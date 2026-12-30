"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, formatPrice, Order } from "@/lib/api";
import { useApp } from "@/context/AppContext";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("order_id");
  const sessionId = searchParams.get("session_id");
  const txRef = searchParams.get("tx_ref");
  const provider = searchParams.get("provider");
  const { token, ready, clearCart, refreshNotifications } = useApp();

  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready || !token || !orderId) return;
    const qs = new URLSearchParams();
    if (sessionId) qs.set("session_id", sessionId);
    if (txRef) qs.set("tx_ref", txRef);
    if (provider) qs.set("provider", provider);
    const queryStr = qs.toString();
    const confirmPath = queryStr
      ? `/api/orders/${orderId}/confirm?${queryStr}`
      : `/api/orders/${orderId}/confirm`;
    apiFetch<Order>(confirmPath, { method: "POST" }, token)
      .then((o) => {
        setOrder(o);
        clearCart();
        refreshNotifications();
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not confirm order"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, token, orderId, sessionId, txRef, provider]);

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-rose-600">Payment Confirmation Issue</h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-2xl border border-emerald-200 bg-white p-8 shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#5B21B6] text-2xl font-bold text-white shadow-md">
          ✓
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900">Order Placed Successfully!</h1>
        <p className="mt-2 text-sm text-slate-600">
          {(() => {
            if (order) {
              return `Order #${order.id} (${formatPrice(order.total_amount, order.currency)}) is confirmed and being prepared.`;
            }
            const gw = provider === "chapa" ? "Chapa" : "Stripe";
            return `Confirming your ${gw} payment...`;
          })()}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/orders"
            className="rounded-full bg-[#5B21B6] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4C1D95]"
          >
            Track Order
          </Link>
          <Link
            href="/"
            className="rounded-full border border-slate-300 px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Confirming payment...</div>}>
      <CheckoutSuccessContent />
    </Suspense>
  );
}
