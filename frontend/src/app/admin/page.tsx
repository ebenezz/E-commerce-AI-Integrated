"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, Product, User } from "@/lib/api";
import { useApp } from "@/context/AppContext";

interface AdminInsights {
  total_revenue: number;
  total_orders: number;
  total_products: number;
  total_users: number;
  top_categories: { category: string; count: number }[];
  summary: string;
  provider: string;
}

export default function AdminDashboardPage() {
  const { user, token, ready } = useApp();
  const [insights, setInsights] = useState<AdminInsights | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    if (!user || !token || user.role !== "admin") {
      setLoading(false);
      return;
    }
    Promise.all([
      apiFetch<AdminInsights>("/api/ai/admin-insights", {}, token),
      apiFetch<User[]>("/api/admin/users", {}, token),
      apiFetch<Product[]>("/api/admin/products", {}, token),
    ])
      .then(([ins, u, p]) => {
        setInsights(ins);
        setUsers(u);
        setProducts(p);
      })
      .finally(() => setLoading(false));
  }, [ready, user, token]);

  const toggleUser = async (id: number) => {
    if (!token) return;
    const updated = await apiFetch<User>(`/api/admin/users/${id}/toggle`, { method: "PATCH" }, token);
    setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
  };

  const toggleProduct = async (id: number) => {
    if (!token) return;
    const updated = await apiFetch<Product>(`/api/admin/products/${id}/toggle`, { method: "PATCH" }, token);
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  if (!ready || loading) return <div className="mx-auto max-w-6xl p-8 text-slate-500">Loading Admin Dashboard...</div>;

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Admin Access Required</h1>
        <Link href="/login" className="mt-4 inline-block rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white">
          Sign In as Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 space-y-8 sm:px-8 lg:px-12">
      <h1 className="text-2xl font-bold text-slate-900">Admin Analytics &amp; Moderation</h1>

      {insights && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Total Revenue</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">${insights.total_revenue.toFixed(2)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Total Orders</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{insights.total_orders}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Products</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{insights.total_products}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Registered Users</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{insights.total_users}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-indigo-950">AI Executive Insights</h2>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {insights.provider}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm text-indigo-900">{insights.summary}</p>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Users Moderation */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Users ({users.length})</h2>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{u.full_name}</p>
                  <p className="text-xs text-slate-500">{u.email} • {u.role}</p>
                </div>
                {u.role !== "admin" && (
                  <button
                    type="button"
                    onClick={() => toggleUser(u.id)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                      u.is_active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {u.is_active ? "Active" : "Suspended"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Products Moderation */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Listings Moderation ({products.length})</h2>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {products.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{p.title}</p>
                  <p className="text-xs text-slate-500">${p.price.toFixed(2)} • {p.category}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleProduct(p.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    p.is_active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {p.is_active ? "Visible" : "Hidden"}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
