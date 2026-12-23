"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, Order } from "@/lib/api";
import { useApp } from "@/context/AppContext";

const STEPS = ["pending", "confirmed", "shipped", "delivered"];

export default function OrdersPage() {
  const { token, ready } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    if (!token) {
      setLoading(false);
      return;
    }
    apiFetch<Order[]>("/api/orders", {}, token)
      .then((data) => setOrders(data))
      .finally(() => setLoading(false));
  }, [ready, token]);

  if (!ready || loading) return <div className="mx-auto max-w-5xl p-8 text-slate-500">Loading orders...</div>;

  if (!token) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to view your orders</h1>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 space-y-6 sm:px-8 lg:px-12">
      <h1 className="text-2xl font-bold text-slate-900">Order Tracking</h1>

      {orders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">
          No orders yet.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const stepIdx = STEPS.indexOf(order.status);
            return (
              <div key={order.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-bold text-slate-900">Order #{order.id}</span>
                    <span className="ml-3 text-xs text-slate-500">Ship to: {order.shipping_address}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold uppercase text-[#5B21B6]">
                      {order.status}
                    </span>
                    <span className="font-bold text-slate-900">${order.total_amount.toFixed(2)}</span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  {STEPS.map((s, idx) => (
                    <div
                      key={s}
                      className={`rounded-full py-1.5 font-semibold capitalize ${
                        idx <= stepIdx ? "bg-[#5B21B6] text-white" : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      {s}
                    </div>
                  ))}
                </div>

                <ul className="space-y-1 text-sm text-slate-700">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex justify-between">
                      <span>
                        {item.quantity}× {item.product_title}
                      </span>
                      <span className="font-medium">${(item.unit_price * item.quantity).toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
