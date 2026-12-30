"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { API_BASE, apiFetch, formatPrice, Order, Product, Review } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import {
  ActionMenu,
  Button,
  Card,
  CardHeader,
  DashboardShell,
  Dropdown,
  Input,
  Modal,
  SearchIcon,
  SparklesIcon,
  StarRating,
  StatCard,
  Table,
  TableColumn,
  Textarea,
} from "@/components/ui";

const CATEGORIES = [
  "Electronics",
  "Fashion",
  "Home & Living",
  "Sports & Outdoors",
  "Books",
  "Services",
];

interface Thread {
  other_user_id: number;
  other_user_name: string;
  other_user_role: string;
  last_message: string;
  last_at: string;
}

interface ChatMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  product_id?: number | null;
  content: string;
  created_at: string;
}

export default function SellerDashboardPage() {
  const { user, token, ready } = useApp();
  const [activeTab, setActiveTab] = useState("overview");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellerReviews, setSellerReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Search & filters per tab
  const [listingSearch, setListingSearch] = useState("");
  const [listingCat, setListingCat] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState("all");
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewStar, setReviewStar] = useState("all");

  // New listing form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [condition, setCondition] = useState<"new" | "like_new" | "good" | "fair">("new");
  const [brandTier, setBrandTier] = useState<"budget" | "standard" | "premium">("standard");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState<"USD" | "ETB">("USD");
  const [stock, setStock] = useState("10");
  const [imageUrl, setImageUrl] = useState("");

  const [aiSuggestion, setAiSuggestion] = useState<{
    suggested_price: number;
    price_min: number;
    price_max: number;
    provider: string;
  } | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [pendingOrderUpdate, setPendingOrderUpdate] = useState<{ order: Order; status: string } | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);

  // Seller Messages state
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeThreadUserId, setActiveThreadUserId] = useState<number | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");

  // Edit listing modal state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("Electronics");
  const [editCondition, setEditCondition] = useState<"new" | "like_new" | "good" | "fair">("new");
  const [editBrandTier, setEditBrandTier] = useState<"budget" | "standard" | "premium">("standard");
  const [editDescription, setEditDescription] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editCurrency, setEditCurrency] = useState<"USD" | "ETB">("USD");
  const [editStock, setEditStock] = useState("0");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [uploadingImage, setUploadingImage] = useState(false);
  const createFileRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (file: File, onSuccess: (url: string) => void) => {
    if (!token) return;
    setUploadingImage(true);
    setMsg("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE}/api/products/upload-image`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Upload failed" }));
        throw new Error(err.detail || "Upload failed");
      }
      const data = (await res.json()) as { image_url: string };
      onSuccess(data.image_url);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingImage(false);
    }
  };

  useEffect(() => {
    if (ready && user && token && (user.role === "seller" || user.role === "admin")) {
      setLoading(true);
      Promise.all([
        apiFetch<Product[]>(`/api/products?seller_id=${user.id}`).catch(() => []),
        apiFetch<Order[]>("/api/orders", {}, token).catch(() => []),
        apiFetch<Review[]>("/api/reviews/seller", {}, token).catch(() => []),
        apiFetch<Thread[]>("/api/messages/threads", {}, token).catch(() => []),
      ])
        .then(([p, o, r, th]) => {
          setProducts(p);
          setOrders(o);
          setSellerReviews(r);
          setThreads(th);
          if (th.length > 0) setActiveThreadUserId(th[0].other_user_id);
        })
        .finally(() => setLoading(false));
    } else if (ready) {
      setLoading(false);
    }
  }, [ready, user, token]);

  useEffect(() => {
    if (!token || !activeThreadUserId) return;
    apiFetch<ChatMessage[]>(`/api/messages/${activeThreadUserId}`, {}, token)
      .then(setThreadMessages)
      .catch(() => setThreadMessages([]));
  }, [token, activeThreadUserId]);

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
    const errs: Record<string, string> = {};
    if (title.trim().length < 2) errs.title = "Title must be at least 2 characters.";
    if (description.trim().length < 5) errs.description = "Description must be at least 5 characters.";
    if (!price || Number(price) <= 0) errs.price = "Enter a valid price greater than 0.";
    if (stock === "" || Number(stock) < 0) errs.stock = "Stock cannot be negative.";
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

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
            currency,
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

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setEditTitle(p.title);
    setEditCategory(p.category);
    setEditCondition(p.condition);
    setEditBrandTier(p.brand_tier);
    setEditDescription(p.description);
    setEditTags(p.tags);
    setEditPrice(String(p.price));
    setEditCurrency(((p.currency || "USD").toUpperCase() === "ETB" ? "ETB" : "USD"));
    setEditStock(String(p.stock));
    setEditImageUrl(p.image_url || "");
    setEditErrors({});
  };

  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingProduct) return;
    const errs: Record<string, string> = {};
    if (editTitle.trim().length < 2) errs.title = "Title must be at least 2 characters.";
    if (editDescription.trim().length < 5) errs.description = "Description must be at least 5 characters.";
    if (!editPrice || Number(editPrice) <= 0) errs.price = "Enter a valid price greater than 0.";
    if (editStock === "" || Number(editStock) < 0) errs.stock = "Stock cannot be negative.";
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const updated = await apiFetch<Product>(
        `/api/products/${editingProduct.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            title: editTitle.trim(),
            description: editDescription.trim(),
            category: editCategory,
            condition: editCondition,
            brand_tier: editBrandTier,
            price: Number(editPrice),
            currency: editCurrency,
            stock: Number(editStock),
            image_url: editImageUrl.trim() || null,
            tags: editTags.trim(),
          }),
        },
        token
      );
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setEditingProduct(null);
      setMsg(`Updated "${updated.title}".`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to update listing");
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = listingSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (listingCat !== "all" && p.category !== listingCat) return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.tags.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, listingSearch, listingCat]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatus !== "all" && o.status !== orderStatus) return false;
      if (q && !String(o.id).includes(q) && !o.shipping_address.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [orders, orderSearch, orderStatus]);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    return sellerReviews.filter((r) => {
      if (reviewStar !== "all" && r.rating !== Number(reviewStar)) return false;
      if (
        q &&
        !(r.product_title || "").toLowerCase().includes(q) &&
        !r.buyer_name.toLowerCase().includes(q) &&
        !r.comment.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sellerReviews, reviewSearch, reviewStar]);

  // Analytical series derived strictly from seller's real DB records
  const salesByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orders) {
      const day = o.created_at ? o.created_at.slice(0, 10) : "Unknown";
      map.set(day, (map.get(day) || 0) + o.total_amount);
    }
    const sorted = Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
    let cumulative = 0;
    return sorted.map(([date, amount]) => {
      cumulative += amount;
      return { date, amount: Math.round(amount * 100) / 100, cumulative: Math.round(cumulative * 100) / 100 };
    });
  }, [orders]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; stock: number }>();
    for (const p of products) {
      const cur = map.get(p.category) || { count: 0, stock: 0 };
      map.set(p.category, { count: cur.count + 1, stock: cur.stock + p.stock });
    }
    return Array.from(map.entries())
      .map(([category, info]) => ({ category, ...info }))
      .sort((a, b) => b.count - a.count);
  }, [products]);

  const orderStatusBreakdown = useMemo(() => {
    const counts: Record<string, number> = { pending: 0, confirmed: 0, shipped: 0, delivered: 0 };
    for (const o of orders) {
      if (o.status in counts) counts[o.status] += 1;
    }
    return counts;
  }, [orders]);

  const ratingDistribution = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of sellerReviews) {
      if (r.rating in counts) counts[r.rating] += 1;
    }
    return counts;
  }, [sellerReviews]);

  const handleSendSellerMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeThreadUserId || !chatDraft.trim()) return;
    const sent = await apiFetch<ChatMessage>(
      "/api/messages",
      {
        method: "POST",
        body: JSON.stringify({ receiver_id: activeThreadUserId, content: chatDraft.trim() }),
      },
      token
    );
    setThreadMessages((prev) => [...prev, sent]);
    setThreads((prev) =>
      prev.map((t) =>
        t.other_user_id === activeThreadUserId ? { ...t, last_message: sent.content, last_at: sent.created_at } : t
      )
    );
    setChatDraft("");
  };

  if (!ready || loading) return <div className="w-full p-8 text-slate-500">Loading Seller Hub...</div>;

  if (!user || user.role !== "seller") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Seller Access Required</h1>
        <p className="mt-2 text-sm text-slate-500">Sign in with a Seller account to manage listings and orders.</p>
      </div>
    );
  }

  const orderColumns: TableColumn<Order>[] = [
    { key: "id", header: "Order", render: (o) => <span className="font-bold text-slate-900">#{o.id}</span> },
    { key: "total", header: "Amount", render: (o) => <span className="font-semibold">{formatPrice(o.total_amount, o.currency)}</span> },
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
      header: "Status",
      render: (o) => (
        <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-[#5B21B6]">
          {o.status}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (o) => (
        <ActionMenu
          items={[
            { label: "View Details", onClick: () => setViewingOrder(o) },
            { label: "Mark Confirmed", onClick: () => setPendingOrderUpdate({ order: o, status: "confirmed" }) },
            { label: "Mark Shipped", onClick: () => setPendingOrderUpdate({ order: o, status: "shipped" }) },
            { label: "Mark Delivered", onClick: () => setPendingOrderUpdate({ order: o, status: "delivered" }) },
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
        <button
          type="button"
          onClick={() => setViewingProduct(p)}
          className="text-left font-semibold text-slate-900 hover:text-[#5B21B6]"
        >
          {p.title}
        </button>
      ),
    },
    { key: "category", header: "Category", render: (p) => <span className="text-xs text-slate-500">{p.category}</span> },
    { key: "price", header: "Price", render: (p) => <span className="font-bold">{formatPrice(p.price, p.currency)}</span> },
    {
      key: "rating",
      header: "Rating",
      render: (p) =>
        p.avg_rating ? (
          <div className="flex items-center gap-1.5 text-xs">
            <StarRating value={Math.round(p.avg_rating)} size="sm" />
            <span className="text-slate-500">({p.review_count})</span>
          </div>
        ) : (
          <span className="text-xs text-slate-400">No reviews</span>
        ),
    },
    { key: "stock", header: "Stock", render: (p) => <span>{p.stock} left</span> },
    {
      key: "actions",
      header: "Actions",
      render: (p) => (
        <ActionMenu
          items={[
            { label: "View Details", onClick: () => setViewingProduct(p) },
            { label: "Edit Listing", onClick: () => openEditProduct(p) },
          ]}
        />
      ),
    },
  ];

  const totalSales = orders.reduce((acc, o) => acc + o.total_amount, 0);
  const avgStoreRating =
    sellerReviews.length > 0
      ? (sellerReviews.reduce((acc, r) => acc + r.rating, 0) / sellerReviews.length).toFixed(1)
      : "—";

  return (
    <DashboardShell
      portalTitle={user.store_name || user.full_name}
      portalSubtitle="Seller Hub"
      activeId={activeTab}
      onSelect={setActiveTab}
      items={[
        { id: "overview", label: "Overview" },
        { id: "listings", label: "My Listings" },
        { id: "orders", label: "Orders & Fulfillment" },
        { id: "reviews", label: "Ratings & Reviews" },
        { id: "messages", label: "Messages" },
      ]}
      headerAction={
        <Button size="sm" onClick={() => setShowCreateModal(true)}>
          + New Listing (AI)
        </Button>
      }
    >
      {msg && (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      {activeTab === "overview" && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Active Listings" value={products.length} />
            <StatCard label="Incoming Orders" value={orders.length} />
            <StatCard label="Order Volume" value={`$${totalSales.toFixed(2)}`} />
            <StatCard
              label="Store Rating"
              value={avgStoreRating === "—" ? "No ratings" : `${avgStoreRating} ★`}
              hint={`${sellerReviews.length} total reviews`}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Revenue Over Time SVG Chart */}
            <Card>
              <CardHeader title="Cumulative Revenue" subtitle="Derived from your real orders" />
              <div className="p-5">
                {salesByDate.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">No order revenue data yet.</p>
                ) : (
                  (() => {
                    const width = 460;
                    const height = 180;
                    const padX = 28;
                    const padY = 24;
                    const maxVal = Math.max(1, ...salesByDate.map((d) => d.cumulative));
                    const stepX = salesByDate.length > 1 ? (width - padX * 2) / (salesByDate.length - 1) : 0;
                    const pts = salesByDate.map((d, idx) => ({
                      ...d,
                      x: salesByDate.length === 1 ? width / 2 : padX + idx * stepX,
                      y: height - padY - (d.cumulative / maxVal) * (height - padY * 2),
                    }));
                    const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
                    const areaPath =
                      pts.length > 1
                        ? `${linePath} L ${pts[pts.length - 1].x} ${height - padY} L ${pts[0].x} ${height - padY} Z`
                        : "";
                    return (
                      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
                        <defs>
                          <linearGradient id="sellerRevArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#5B21B6" stopOpacity="0.28" />
                            <stop offset="100%" stopColor="#5B21B6" stopOpacity="0.02" />
                          </linearGradient>
                        </defs>
                        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#E2E8F0" strokeWidth="1" />
                        {areaPath && <path d={areaPath} fill="url(#sellerRevArea)" />}
                        {pts.length > 1 && (
                          <path d={linePath} fill="none" stroke="#5B21B6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        )}
                        {pts.map((p) => (
                          <g key={p.date}>
                            <circle cx={p.x} cy={p.y} r="5" fill="#5B21B6" stroke="#FFFFFF" strokeWidth="2" />
                            <text x={p.x} y={p.y - 10} textAnchor="middle" className="fill-slate-800 text-[10px] font-bold">
                              ${p.cumulative.toFixed(0)}
                            </text>
                            <text x={p.x} y={height - 4} textAnchor="middle" className="fill-slate-400 text-[9px]">
                              {p.date.slice(5)}
                            </text>
                          </g>
                        ))}
                      </svg>
                    );
                  })()
                )}
              </div>
            </Card>

            {/* Order Fulfillment Breakdown */}
            <Card>
              <CardHeader title="Order Fulfillment" subtitle="Orders grouped by current status" />
              <div className="p-5 space-y-3">
                {Object.entries(orderStatusBreakdown).map(([st, cnt]) => {
                  const maxCnt = Math.max(1, ...Object.values(orderStatusBreakdown));
                  const pct = Math.round((cnt / maxCnt) * 100);
                  return (
                    <div key={st} className="space-y-1 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span className="capitalize text-slate-700">{st}</span>
                        <span className="text-slate-900">{cnt}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-[#5B21B6]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Listings by Category */}
            <Card>
              <CardHeader title="Listings by Category" subtitle="Catalog & inventory distribution" />
              <div className="p-5 space-y-3">
                {categoryBreakdown.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">No listings yet.</p>
                ) : (
                  categoryBreakdown.map((c) => {
                    const maxCnt = Math.max(1, ...categoryBreakdown.map((x) => x.count));
                    const pct = Math.round((c.count / maxCnt) * 100);
                    return (
                      <div key={c.category} className="space-y-1 text-xs">
                        <div className="flex justify-between font-semibold">
                          <span className="text-slate-700">{c.category}</span>
                          <span className="text-slate-900">
                            {c.count} items • {c.stock} in stock
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-[#4F46E5]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Rating Distribution */}
            <Card>
              <CardHeader title="Customer Rating Breakdown" subtitle="5-star to 1-star distribution" />
              <div className="p-5 space-y-3">
                {[5, 4, 3, 2, 1].map((star) => {
                  const cnt = ratingDistribution[star] || 0;
                  const maxCnt = Math.max(1, ...Object.values(ratingDistribution));
                  const pct = Math.round((cnt / maxCnt) * 100);
                  return (
                    <div key={star} className="flex items-center gap-3 text-xs">
                      <span className="w-12 font-bold text-amber-500">{star} ★</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-6 text-right font-semibold text-slate-700">{cnt}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "listings" && (
        <Card>
          <CardHeader title={`All Store Listings (${filteredProducts.length})`} subtitle="Manage inventory & pricing" />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={listingSearch}
                  onChange={(e) => setListingSearch(e.target.value)}
                  placeholder="Search listings or tags..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <Dropdown
                value={listingCat}
                onChange={setListingCat}
                options={[
                  { label: "All Categories", value: "all" },
                  ...CATEGORIES.map((c) => ({ label: c, value: c })),
                ]}
              />
            </div>
            <Table columns={productColumns} data={filteredProducts} keyExtractor={(p) => p.id} emptyText="No matching listings." />
          </div>
        </Card>
      )}

      {activeTab === "orders" && (
        <Card>
          <CardHeader title={`Orders & Fulfillment (${filteredOrders.length})`} subtitle="Update shipping & delivery status" />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search Order # or address..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <Dropdown
                value={orderStatus}
                onChange={setOrderStatus}
                options={[
                  { label: "All Statuses", value: "all" },
                  { label: "Pending", value: "pending" },
                  { label: "Confirmed", value: "confirmed" },
                  { label: "Shipped", value: "shipped" },
                  { label: "Delivered", value: "delivered" },
                ]}
              />
            </div>
            <Table columns={orderColumns} data={filteredOrders} keyExtractor={(o) => o.id} emptyText="No matching orders." />
          </div>
        </Card>
      )}

      {activeTab === "reviews" && (
        <Card>
          <CardHeader
            title={`Customer Ratings & Reviews (${filteredReviews.length})`}
            subtitle={`Store average: ${avgStoreRating === "—" ? "No ratings yet" : `${avgStoreRating} / 5.0`}`}
          />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  placeholder="Search product, buyer, or comment..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <Dropdown
                value={reviewStar}
                onChange={setReviewStar}
                options={[
                  { label: "All Ratings", value: "all" },
                  { label: "5 Stars", value: "5" },
                  { label: "4 Stars", value: "4" },
                  { label: "3 Stars", value: "3" },
                  { label: "2 Stars", value: "2" },
                  { label: "1 Star", value: "1" },
                ]}
              />
            </div>

            {filteredReviews.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No matching reviews.</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredReviews.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {r.product_image && (
                          <img
                            src={r.product_image}
                            alt={r.product_title || "Product"}
                            className="h-10 w-10 rounded-lg object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {r.product_title || `Product #${r.product_id}`}
                          </p>
                          <p className="text-[11px] text-slate-500">by {r.buyer_name}</p>
                        </div>
                      </div>
                      <StarRating value={r.rating} size="sm" />
                    </div>
                    {r.comment ? (
                      <p className="text-sm text-slate-700">{r.comment}</p>
                    ) : (
                      <p className="text-xs italic text-slate-400">Rating only (no comment)</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {activeTab === "messages" && (
        <Card>
          <CardHeader title="Buyer Messages" subtitle="Respond to customer inquiries inside Seller Hub" />
          <div className="p-4">
            {threads.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No buyer messages yet.</p>
            ) : (
              <div className="grid min-h-[400px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 md:grid-cols-3">
                <div className="border-r border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  {threads.map((t) => (
                    <button
                      key={t.other_user_id}
                      type="button"
                      onClick={() => setActiveThreadUserId(t.other_user_id)}
                      className={`w-full rounded-xl p-3 text-left transition ${
                        activeThreadUserId === t.other_user_id
                          ? "bg-[#5B21B6] text-white"
                          : "bg-white hover:bg-slate-100"
                      }`}
                    >
                      <p className="text-xs font-bold">{t.other_user_name}</p>
                      <p className={`truncate text-[11px] ${activeThreadUserId === t.other_user_id ? "text-violet-100" : "text-slate-500"}`}>
                        {t.last_message}
                      </p>
                    </button>
                  ))}
                </div>
                <div className="flex flex-col md:col-span-2">
                  <div className="flex-1 space-y-2.5 overflow-y-auto p-4 max-h-80">
                    {threadMessages.map((m) => {
                      const mine = m.sender_id === user.id;
                      return (
                        <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-xs ${
                              mine ? "bg-[#5B21B6] text-white" : "bg-slate-100 text-slate-900"
                            }`}
                          >
                            {m.content}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <form noValidate onSubmit={handleSendSellerMessage} className="flex gap-2 border-t border-slate-200 p-3">
                    <input
                      type="text"
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder="Reply to buyer..."
                      className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                    />
                    <Button type="submit" size="sm" disabled={!chatDraft.trim()}>
                      Send
                    </Button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      <Modal open={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create New Listing">
        <form noValidate onSubmit={handleCreateProduct} className="space-y-4">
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

          <Input
            label="Product Title"
            type="text"
            value={title}
            error={formErrors.title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Wireless Smart Watch Pro"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Dropdown
              label="Category"
              fullWidth
              value={category}
              onChange={setCategory}
              options={CATEGORIES.map((c) => ({ label: c, value: c }))}
            />
            <Dropdown
              label="Condition"
              fullWidth
              value={condition}
              onChange={(v) => setCondition(v as "new" | "like_new" | "good" | "fair")}
              options={[
                { label: "New", value: "new" },
                { label: "Like New", value: "like_new" },
                { label: "Good", value: "good" },
                { label: "Fair", value: "fair" },
              ]}
            />
            <Dropdown
              label="Brand Tier"
              fullWidth
              value={brandTier}
              onChange={(v) => setBrandTier(v as "budget" | "standard" | "premium")}
              options={[
                { label: "Budget", value: "budget" },
                { label: "Standard", value: "standard" },
                { label: "Premium", value: "premium" },
              ]}
            />
          </div>

          <Textarea
            label="Description"
            rows={3}
            value={description}
            error={formErrors.description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label={`Price (${currency})`}
              type="number"
              step="0.01"
              value={price}
              error={formErrors.price}
              onChange={(e) => setPrice(e.target.value)}
            />
            <Dropdown
              label="Currency"
              fullWidth
              value={currency}
              onChange={(val) => setCurrency(val as "USD" | "ETB")}
              options={[
                { label: "USD ($)", value: "USD" },
                { label: "ETB (Birr)", value: "ETB" },
              ]}
            />
            <Input
              label="Stock"
              type="number"
              value={stock}
              error={formErrors.stock}
              onChange={(e) => setStock(e.target.value)}
            />
            <Input
              label="Tags"
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="smart,watch,pro"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">Product Image</span>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={createFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageUpload(file, setImageUrl);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingImage}
                onClick={() => createFileRef.current?.click()}
              >
                {uploadingImage ? "Uploading..." : "Upload Image"}
              </Button>
              <span className="text-[11px] text-slate-400">or paste an image URL below</span>
            </div>
            <Input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... or uploaded image"
            />
            {imageUrl && (
              <img src={imageUrl} alt="Preview" className="h-24 w-24 rounded-xl border border-slate-200 object-cover" />
            )}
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

      <Modal
        open={Boolean(pendingOrderUpdate)}
        onClose={() => setPendingOrderUpdate(null)}
        title="Confirm Order Update"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Update Order <span className="font-bold text-slate-900">#{pendingOrderUpdate?.order.id}</span> to{" "}
            <span className="font-bold uppercase text-[#5B21B6]">{pendingOrderUpdate?.status}</span>?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPendingOrderUpdate(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={async () => {
                if (pendingOrderUpdate) {
                  await handleOrderStatus(pendingOrderUpdate.order.id, pendingOrderUpdate.status);
                  setMsg(`Order #${pendingOrderUpdate.order.id} marked as ${pendingOrderUpdate.status}.`);
                  setPendingOrderUpdate(null);
                }
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Listing Modal */}
      <Modal open={Boolean(editingProduct)} onClose={() => setEditingProduct(null)} title="Edit Listing">
        <form noValidate onSubmit={handleSaveEditProduct} className="space-y-4">
          <Input
            label="Product Title"
            type="text"
            value={editTitle}
            error={editErrors.title}
            onChange={(e) => setEditTitle(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Dropdown
              label="Category"
              fullWidth
              value={editCategory}
              onChange={setEditCategory}
              options={CATEGORIES.map((c) => ({ label: c, value: c }))}
            />
            <Dropdown
              label="Condition"
              fullWidth
              value={editCondition}
              onChange={(v) => setEditCondition(v as "new" | "like_new" | "good" | "fair")}
              options={[
                { label: "New", value: "new" },
                { label: "Like New", value: "like_new" },
                { label: "Good", value: "good" },
                { label: "Fair", value: "fair" },
              ]}
            />
            <Dropdown
              label="Brand Tier"
              fullWidth
              value={editBrandTier}
              onChange={(v) => setEditBrandTier(v as "budget" | "standard" | "premium")}
              options={[
                { label: "Budget", value: "budget" },
                { label: "Standard", value: "standard" },
                { label: "Premium", value: "premium" },
              ]}
            />
          </div>

          <Textarea
            label="Description"
            rows={3}
            value={editDescription}
            error={editErrors.description}
            onChange={(e) => setEditDescription(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label={`Price (${editCurrency})`}
              type="number"
              step="0.01"
              value={editPrice}
              error={editErrors.price}
              onChange={(e) => setEditPrice(e.target.value)}
            />
            <Dropdown
              label="Currency"
              fullWidth
              value={editCurrency}
              onChange={(val) => setEditCurrency(val as "USD" | "ETB")}
              options={[
                { label: "USD ($)", value: "USD" },
                { label: "ETB (Birr)", value: "ETB" },
              ]}
            />
            <Input
              label="Stock"
              type="number"
              value={editStock}
              error={editErrors.stock}
              onChange={(e) => setEditStock(e.target.value)}
            />
            <Input
              label="Tags"
              type="text"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">Product Image</span>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={editFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageUpload(file, setEditImageUrl);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingImage}
                onClick={() => editFileRef.current?.click()}
              >
                {uploadingImage ? "Uploading..." : "Upload Image"}
              </Button>
              <span className="text-[11px] text-slate-400">or paste an image URL below</span>
            </div>
            <Input
              type="url"
              value={editImageUrl}
              onChange={(e) => setEditImageUrl(e.target.value)}
              placeholder="https://... or uploaded image"
            />
            {editImageUrl && (
              <img src={editImageUrl} alt="Preview" className="h-24 w-24 rounded-xl border border-slate-200 object-cover" />
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingProduct(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Order Details Modal */}
      <Modal
        open={Boolean(viewingOrder)}
        onClose={() => setViewingOrder(null)}
        title={`Order #${viewingOrder?.id || ""} Details`}
      >
        {viewingOrder && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div>
                <p className="text-slate-500">Status</p>
                <p className="font-bold uppercase text-[#5B21B6]">{viewingOrder.status}</p>
              </div>
              <div>
                <p className="text-slate-500">Payment</p>
                <p className="font-bold capitalize text-emerald-700">{viewingOrder.payment_status}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-500">Shipping Address</p>
                <p className="font-semibold text-slate-900">{viewingOrder.shipping_address}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Items</p>
              {viewingOrder.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {item.image_url && (
                      <img src={item.image_url} alt={item.product_title} className="h-10 w-10 rounded-lg object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{item.product_title}</p>
                      <p className="text-xs text-slate-500">
                        {item.quantity} × {formatPrice(item.unit_price, viewingOrder.currency)}
                      </p>
                    </div>
                  </div>
                  <span className="font-bold text-slate-900">
                    {formatPrice(item.quantity * item.unit_price, viewingOrder.currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="font-semibold text-slate-600">Total</span>
              <span className="text-lg font-extrabold text-slate-900">{formatPrice(viewingOrder.total_amount, viewingOrder.currency)}</span>
            </div>
          </div>
        )}
      </Modal>

      {/* View Listing Details Modal (stays inside Seller Hub) */}
      <Modal
        open={Boolean(viewingProduct)}
        onClose={() => setViewingProduct(null)}
        title={viewingProduct?.title || "Listing Details"}
      >
        {viewingProduct && (
          <div className="space-y-4 text-sm">
            {viewingProduct.image_url && (
              <img
                src={viewingProduct.image_url}
                alt={viewingProduct.title}
                className="h-56 w-full rounded-2xl object-cover"
              />
            )}
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Category</p>
                <p className="font-bold text-slate-900">{viewingProduct.category}</p>
              </div>
              <div>
                <p className="text-slate-500">Condition</p>
                <p className="font-bold capitalize text-slate-900">{viewingProduct.condition.replace("_", " ")}</p>
              </div>
              <div>
                <p className="text-slate-500">Price</p>
                <p className="font-bold text-[#5B21B6]">{formatPrice(viewingProduct.price, viewingProduct.currency)}</p>
              </div>
              <div>
                <p className="text-slate-500">Stock</p>
                <p className="font-bold text-slate-900">{viewingProduct.stock} left</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Description</p>
              <p className="mt-1 text-slate-700">{viewingProduct.description}</p>
            </div>
            {viewingProduct.tags && (
              <div className="flex flex-wrap gap-1.5">
                {viewingProduct.tags.split(",").map((tag) => (
                  <span key={tag} className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-[#5B21B6]">
                    #{tag.trim()}
                  </span>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setViewingProduct(null)}>
                Close
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const p = viewingProduct;
                  setViewingProduct(null);
                  openEditProduct(p);
                }}
              >
                Edit Listing
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardShell>
  );
}
