"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, Order, Product } from "@/lib/api";
import { useApp } from "@/context/AppContext";

const CATEGORIES = [
  "Electronics",
  "Fashion",
  "Home & Living",
  "Sports & Outdoors",
  "Books",
  "Services",
];

export default function SellerDashboardPage() {
  const { user, token, ready } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  // New listing form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [condition, setCondition] = useState<"new" | "like_new" | "good" | "fair">("new");
  const [brandTier, setBrandTier] = useState<"budget" | "standard" | "premium">("standard");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("10");
  const [imageUrl, setImageUrl] = useState(
    "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600"
  );

  const [aiSuggestion, setAiSuggestion] = useState<{
    suggested_price: number;
    price_min: number;
    price_max: number;
    provider: string;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadData = () => {
    if (!user || !token) return;
    setLoading(true);
    Promise.all([
      apiFetch<Product[]>(`/api/products?seller_id=${user.id}`),
      apiFetch<Order[]>("/api/orders", {}, token),
    ])
      .then(([p, o]) => {
        setProducts(p);
        setOrders(o);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (ready && user && token && (user.role === "seller" || user.role === "admin")) {
      loadData();
    } else if (ready) {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user, token]);

  const handleAiAssist = async () => {
    if (!title.trim()) return;
    setAiLoading(true);
    setMsg("");
    try {
      const res = await apiFetch<{
        description: string;
        tags: string;
        suggested_price: number;
        price_min: number;
        price_max: number;
        provider: string;
      }>("/api/ai/listing-helper", {
        method: "POST",
        body: JSON.stringify({
          title,
          category,
          condition,
          brand_tier: brandTier,
        }),
      });
      setDescription(res.description);
      setTags(res.tags);
      setPrice(String(res.suggested_price));
      setAiSuggestion({
        suggested_price: res.suggested_price,
        price_min: res.price_min,
        price_max: res.price_max,
        provider: res.provider,
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setMsg("");
    try {
      const created = await apiFetch<Product>(
        "/api/products",
        {
          method: "POST",
          body: JSON.stringify({
            title,
            description,
            category,
            condition,
            brand_tier: brandTier,
            price: Number(price),
            stock: Number(stock),
            image_url: imageUrl || null,
            tags,
          }),
        },
        token
      );
      setProducts((prev) => [created, ...prev]);
      setTitle("");
      setDescription("");
      setTags("");
      setPrice("");
      setAiSuggestion(null);
      setMsg(`Published "${created.title}"!`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to publish listing");
    } finally {
      setSaving(false);
    }
  };

  const handleOrderStatus = async (orderId: number, status: string) => {
    if (!token) return;
    const updated = await apiFetch<Order>(
      `/api/orders/${orderId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      },
      token
    );
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
  };

  if (!ready || loading) return <div className="mx-auto max-w-6xl p-8 text-slate-500">Loading Seller Hub...</div>;

  if (!user || (user.role !== "seller" && user.role !== "admin")) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Seller Access Required</h1>
        <p className="mt-2 text-sm text-slate-500">Sign in with a Seller account to manage listings and orders.</p>
        <Link href="/login" className="mt-4 inline-block rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white">
          Go to Login
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 space-y-10 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Seller Hub — {user.store_name || user.full_name}
          </h1>
          <p className="text-sm text-slate-500">
            Create listings with AI copy + ML Price Suggestion, and fulfill customer orders.
          </p>
        </div>
        <div className="flex gap-4 text-sm">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2">
            <span className="text-slate-500">Listings: </span>
            <span className="font-bold text-slate-900">{products.length}</span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2">
            <span className="text-slate-500">Orders: </span>
            <span className="font-bold text-slate-900">{orders.length}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Create Product + AI Helper */}
        <form onSubmit={handleCreateProduct} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Create New Listing</h2>
            <button
              type="button"
              disabled={!title.trim() || aiLoading}
              onClick={handleAiAssist}
              className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {aiLoading ? "Generating..." : "AI Auto-Fill & Price"}
            </button>
          </div>

          {aiSuggestion && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900">
              <p className="font-semibold">
                ML Price Suggestion (RandomForest): ${aiSuggestion.suggested_price.toFixed(2)}
              </p>
              <p className="text-violet-700">
                Recommended range: ${aiSuggestion.price_min.toFixed(2)} – ${aiSuggestion.price_max.toFixed(2)} • Copy provider: {aiSuggestion.provider}
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Product Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Wireless Smart Watch Pro"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as "new" | "like_new" | "good" | "fair")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              >
                <option value="new">New</option>
                <option value="like_new">Like New</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Brand Tier</label>
              <select
                value={brandTier}
                onChange={(e) => setBrandTier(e.target.value as "budget" | "standard" | "premium")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              >
                <option value="budget">Budget</option>
                <option value="standard">Standard</option>
                <option value="premium">Premium</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Price ($)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Stock</label>
              <input
                type="number"
                min="0"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tags</label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="smart,watch,pro"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Image URL</label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {msg && <p className="text-xs font-semibold text-emerald-700">{msg}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Publishing..." : "Publish Listing"}
          </button>
        </form>

        {/* Incoming Orders */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Incoming Orders</h2>
            {orders.length === 0 ? (
              <p className="text-sm text-slate-500">No orders containing your products yet.</p>
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto">
                {orders.map((o) => (
                  <div key={o.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Order #{o.id}</span>
                      <select
                        value={o.status}
                        onChange={(e) => handleOrderStatus(o.id, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      >
                        <option value="pending">pending</option>
                        <option value="confirmed">confirmed</option>
                        <option value="shipped">shipped</option>
                        <option value="delivered">delivered</option>
                      </select>
                    </div>
                    <p className="text-xs text-slate-500">
                      Total: ${o.total_amount.toFixed(2)} • Payment: {o.payment_status}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Seller Products */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Your Active Listings</h2>
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {products.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-sm">
                  <Link href={`/products/${p.id}`} className="font-medium text-slate-800 hover:text-indigo-600">
                    {p.title}
                  </Link>
                  <span className="text-xs font-semibold text-slate-600">
                    ${p.price.toFixed(2)} • {p.stock} left
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
