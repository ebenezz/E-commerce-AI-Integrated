"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, Order, Product } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import {
  Button,
  Card,
  CardHeader,
  Dropdown,
  Modal,
  SparklesIcon,
  StatCard,
  Table,
  TableColumn,
} from "@/components/ui";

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
  const [showCreateModal, setShowCreateModal] = useState(false);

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

  useEffect(() => {
    if (ready && user && token && (user.role === "seller" || user.role === "admin")) {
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
    } else if (ready) {
      setLoading(false);
    }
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
        body: JSON.stringify({ title, category, condition, brand_tier: brandTier }),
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
      setShowCreateModal(false);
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
      { method: "PATCH", body: JSON.stringify({ status }) },
      token
    );
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
  };

  if (!ready || loading) return <div className="w-full p-8 text-slate-500">Loading Seller Hub...</div>;

  if (!user || (user.role !== "seller" && user.role !== "admin")) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Seller Access Required</h1>
        <p className="mt-2 text-sm text-slate-500">Sign in with a Seller account to manage listings and orders.</p>
        <Link href="/login" className="mt-4 inline-block">
          <Button>Go to Login</Button>
        </Link>
      </div>
    );
  }

  const orderColumns: TableColumn<Order>[] = [
    { key: "id", header: "Order", render: (o) => <span className="font-bold text-slate-900">#{o.id}</span> },
    { key: "total", header: "Amount", render: (o) => <span className="font-semibold">${o.total_amount.toFixed(2)}</span> },
    {
      key: "payment",
      header: "Payment",
      render: (o) => (
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
          {o.payment_status}
        </span>
      ),
    },
    {
      key: "status",
      header: "Fulfillment",
      render: (o) => (
        <Dropdown
          value={o.status}
          onChange={(val) => handleOrderStatus(o.id, val)}
          options={[
            { label: "Pending", value: "pending" },
            { label: "Confirmed", value: "confirmed" },
            { label: "Shipped", value: "shipped" },
            { label: "Delivered", value: "delivered" },
          ]}
        />
      ),
    },
  ];

  const productColumns: TableColumn<Product>[] = [
    {
      key: "title",
      header: "Product",
      render: (p) => (
        <Link href={`/products/${p.id}`} className="font-semibold text-slate-900 hover:text-[#5B21B6]">
          {p.title}
        </Link>
      ),
    },
    { key: "category", header: "Category", render: (p) => <span className="text-xs text-slate-500">{p.category}</span> },
    { key: "price", header: "Price", render: (p) => <span className="font-bold">${p.price.toFixed(2)}</span> },
    { key: "stock", header: "Stock", render: (p) => <span>{p.stock} left</span> },
  ];

  const totalSales = orders.reduce((acc, o) => acc + o.total_amount, 0);

  return (
    <div className="w-full px-4 py-8 space-y-8 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Seller Hub — {user.store_name || user.full_name}
          </h1>
          <p className="text-sm text-slate-500">
            Create listings with AI copy + ML Price Suggestion, and fulfill customer orders.
          </p>
        </div>
        <Button onClick={() => setShowCreateModal(true)}>+ New Listing (AI Assisted)</Button>
      </div>

      {msg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Active Listings" value={products.length} />
        <StatCard label="Incoming Orders" value={orders.length} />
        <StatCard label="Order Volume" value={`$${totalSales.toFixed(2)}`} />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Card>
          <CardHeader title="Incoming Orders" subtitle="Update shipping & delivery status" />
          <div className="p-4">
            <Table columns={orderColumns} data={orders} keyExtractor={(o) => o.id} emptyText="No orders yet." />
          </div>
        </Card>

        <Card>
          <CardHeader title="Your Listings" subtitle="Manage inventory & pricing" />
          <div className="p-4">
            <Table columns={productColumns} data={products} keyExtractor={(p) => p.id} emptyText="No listings yet." />
          </div>
        </Card>
      </div>

      <Modal open={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create New Listing">
        <form onSubmit={handleCreateProduct} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-violet-50 p-3">
            <span className="text-xs font-semibold text-[#5B21B6]">
              Enter a title &amp; click AI Auto-Fill to generate copy + ML price!
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!title.trim() || aiLoading}
              onClick={handleAiAssist}
            >
              <SparklesIcon className="h-3.5 w-3.5" />
              {aiLoading ? "Generating..." : "AI Auto-Fill"}
            </Button>
          </div>

          {aiSuggestion && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900">
              <p className="font-semibold">
                ML Price Suggestion (RandomForest): ${aiSuggestion.suggested_price.toFixed(2)}
              </p>
              <p className="text-violet-700">
                Range: ${aiSuggestion.price_min.toFixed(2)} – ${aiSuggestion.price_max.toFixed(2)} • Copy: {aiSuggestion.provider}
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
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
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
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tags</label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="smart,watch,pro"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Image URL</label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Publishing..." : "Publish Listing"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
