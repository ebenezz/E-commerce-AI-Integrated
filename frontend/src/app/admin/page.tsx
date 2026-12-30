"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch, Complaint, formatPrice, Order, Product, User, UserRole } from "@/lib/api";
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
  Pagination,
  SearchIcon,
  SparklesIcon,
  StarRating,
  StatCard,
  Table,
  TableColumn,
  Textarea,
} from "@/components/ui";

interface AdminInsights {
  total_revenue: number;
  total_orders: number;
  total_products: number;
  total_users: number;
  top_categories: { category: string; count: number }[];
  summary: string;
  provider: string;
}

interface AdminAnalytics {
  users_by_role: { buyer: number; seller: number; admin: number };
  user_signups: { date: string; count: number; cumulative: number }[];
  orders_by_status: Record<string, number>;
  categories_breakdown: { category: string; count: number; revenue: number }[];
}

interface AdminReview {
  id: number;
  product_id: number;
  product_title: string;
  seller_name: string;
  buyer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface AdminNotification {
  id: number;
  user_id: number;
  recipient_name: string;
  recipient_email: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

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

const PAGE_SIZE = 8;
const ORDER_STEPS = [
  { key: "pending", label: "Order Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

function OrderProgressMini({ status }: Readonly<{ status: Order["status"] }>) {
  if (status === "cancelled") {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
        This order was cancelled.
      </div>
    );
  }
  const currentIdx = Math.max(0, ORDER_STEPS.findIndex((s) => s.key === status));
  const pct = (currentIdx / (ORDER_STEPS.length - 1)) * 100;

  return (
    <div className="relative py-2">
      <div className="absolute left-6 right-6 top-5 h-1 rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-[#5B21B6] transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="relative grid grid-cols-4 gap-2 text-center">
        {ORDER_STEPS.map((step, idx) => {
          const done = idx < currentIdx;
          const active = idx === currentIdx;
          return (
            <div key={step.key} className="flex flex-col items-center">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                  done
                    ? "border-[#5B21B6] bg-[#5B21B6] text-white"
                    : active
                    ? "border-[#5B21B6] bg-white text-[#5B21B6] ring-4 ring-violet-100"
                    : "border-slate-200 bg-white text-slate-400"
                }`}
              >
                {done ? "✓" : idx + 1}
              </div>
              <span className={`mt-1.5 text-[11px] font-semibold ${done || active ? "text-slate-900" : "text-slate-400"}`}>
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function UserSignupsChart({ data }: Readonly<{ data: AdminAnalytics["user_signups"] }>) {
  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-slate-400">No user signup records yet.</p>;
  }

  const width = 460;
  const height = 180;
  const padX = 28;
  const padY = 22;
  const maxVal = Math.max(1, ...data.map((d) => d.cumulative));
  const stepX = data.length > 1 ? (width - padX * 2) / (data.length - 1) : 0;

  const points = data.map((d, idx) => {
    const x = data.length === 1 ? width / 2 : padX + idx * stepX;
    const y = height - padY - (d.cumulative / maxVal) * (height - padY * 2);
    return { x, y, ...d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${height - padY} L ${points[0].x} ${height - padY} Z`
      : "";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
      <defs>
        <linearGradient id="signupArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5B21B6" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#5B21B6" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#E2E8F0" strokeWidth="1" />
      {areaPath && <path d={areaPath} fill="url(#signupArea)" />}
      {points.length > 1 && (
        <path d={linePath} fill="none" stroke="#5B21B6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {points.map((p) => (
        <g key={p.date}>
          <circle cx={p.x} cy={p.y} r="5" fill="#5B21B6" stroke="#FFFFFF" strokeWidth="2" />
          <text x={p.x} y={p.y - 10} textAnchor="middle" className="fill-slate-800 text-[10px] font-bold">
            {p.cumulative}
          </text>
          <text x={p.x} y={height - 4} textAnchor="middle" className="fill-slate-400 text-[9px]">
            {p.date.slice(5)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function UsersByRoleChart({ roles }: Readonly<{ roles: AdminAnalytics["users_by_role"] }>) {
  const customers = roles.buyer || 0;
  const sellers = roles.seller || 0;
  const admins = roles.admin || 0;
  const total = Math.max(1, customers + sellers + admins);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const custDash = (customers / total) * circumference;
  const sellDash = (sellers / total) * circumference;
  const adminDash = (admins / total) * circumference;

  return (
    <div className="flex flex-col items-center justify-center gap-6 sm:flex-row">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="18" />
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#5B21B6" strokeWidth="18" strokeDasharray={`${custDash} ${circumference}`} strokeDashoffset={0} />
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#4F46E5" strokeWidth="18" strokeDasharray={`${sellDash} ${circumference}`} strokeDashoffset={-custDash} />
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#0F172A" strokeWidth="18" strokeDasharray={`${adminDash} ${circumference}`} strokeDashoffset={-(custDash + sellDash)} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-extrabold text-slate-900">{customers + sellers + admins}</span>
          <span className="text-[10px] font-semibold uppercase text-slate-400">Users</span>
        </div>
      </div>

      <div className="w-full max-w-xs space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-semibold text-slate-700">
            <span className="h-3 w-3 rounded-full bg-[#5B21B6]" />
            Customers (Buyers)
          </span>
          <span className="font-bold text-slate-900">
            {customers} ({Math.round((customers / total) * 100)}%)
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-semibold text-slate-700">
            <span className="h-3 w-3 rounded-full bg-[#4F46E5]" />
            Sellers (Vendors)
          </span>
          <span className="font-bold text-slate-900">
            {sellers} ({Math.round((sellers / total) * 100)}%)
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-semibold text-slate-700">
            <span className="h-3 w-3 rounded-full bg-[#0F172A]" />
            Admins
          </span>
          <span className="font-bold text-slate-900">
            {admins} ({Math.round((admins / total) * 100)}%)
          </span>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const { user, token, ready } = useApp();
  const [activeTab, setActiveTab] = useState("overview");
  const [insights, setInsights] = useState<AdminInsights | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeThreadUserId, setActiveThreadUserId] = useState<number | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [loading, setLoading] = useState(true);

  // Filters & Pagination
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [userPage, setUserPage] = useState(1);
  const [feedback, setFeedback] = useState("");

  const [prodSearch, setProdSearch] = useState("");
  const [prodCategory, setProdCategory] = useState("all");
  const [prodVisibility, setProdVisibility] = useState("all");
  const [prodPage, setProdPage] = useState(1);

  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [orderPage, setOrderPage] = useState(1);

  const [revSearch, setRevSearch] = useState("");
  const [revStar, setRevStar] = useState("all");
  const [revPage, setRevPage] = useState(1);

  const [bcSearch, setBcSearch] = useState("");
  const [bcPage, setBcPage] = useState(1);

  const [compSearch, setCompSearch] = useState("");
  const [compStatusFilter, setCompStatusFilter] = useState("all");
  const [compPage, setCompPage] = useState(1);

  // Modals: Create User & Broadcast
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("buyer");
  const [newStore, setNewStore] = useState("");
  const [userFormErrors, setUserFormErrors] = useState<Record<string, string>>({});
  const [savingUser, setSavingUser] = useState(false);

  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [bcTarget, setBcTarget] = useState("all");
  const [bcUserId, setBcUserId] = useState("");
  const [bcTitle, setBcTitle] = useState("");
  const [bcBody, setBcBody] = useState("");
  const [bcErrors, setBcErrors] = useState<Record<string, string>>({});
  const [sendingBc, setSendingBc] = useState(false);

  // Detail Modals
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [viewingNotification, setViewingNotification] = useState<AdminNotification | null>(null);
  const [viewingComplaint, setViewingComplaint] = useState<Complaint | null>(null);
  const [resolvingComplaint, setResolvingComplaint] = useState<Complaint | null>(null);
  const [resStatus, setResStatus] = useState<Complaint["status"]>("investigating");
  const [resNote, setResNote] = useState("");
  const [contactingComplaint, setContactingComplaint] = useState<Complaint | null>(null);
  const [sellerMsg, setSellerMsg] = useState("");
  const [sellerMsgErr, setSellerMsgErr] = useState("");

  // Confirmation Modals
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [togglingUser, setTogglingUser] = useState<User | null>(null);
  const [togglingProduct, setTogglingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deletingReview, setDeletingReview] = useState<AdminReview | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!user || !token || user.role !== "admin") {
      setLoading(false);
      return;
    }
    // Load fast DB data first without blocking on Gemini AI
    Promise.all([
      apiFetch<AdminAnalytics>("/api/admin/analytics", {}, token).catch(() => null),
      apiFetch<User[]>("/api/admin/users", {}, token).catch(() => []),
      apiFetch<Product[]>("/api/admin/products", {}, token).catch(() => []),
      apiFetch<Order[]>("/api/orders", {}, token).catch(() => []),
      apiFetch<AdminReview[]>("/api/admin/reviews", {}, token).catch(() => []),
      apiFetch<AdminNotification[]>("/api/admin/notifications", {}, token).catch(() => []),
      apiFetch<Complaint[]>("/api/complaints", {}, token).catch(() => []),
      apiFetch<Thread[]>("/api/messages/threads", {}, token).catch(() => []),
    ])
      .then(([ana, u, p, o, r, n, c, th]) => {
        setAnalytics(ana);
        setUsers(u);
        setProducts(p);
        setOrders(o);
        setReviews(r);
        setNotifications(n);
        setComplaints(c);
        setThreads(th);
        if (th.length > 0) setActiveThreadUserId(th[0].other_user_id);
      })
      .finally(() => setLoading(false));

    // Fetch AI Executive Insights asynchronously so it never blocks dashboard load
    apiFetch<AdminInsights>("/api/ai/admin-insights", {}, token)
      .then(setInsights)
      .catch(() => null);
  }, [ready, user, token]);

  useEffect(() => {
    if (!token || !activeThreadUserId) return;
    apiFetch<ChatMessage[]>(`/api/messages/${activeThreadUserId}`, {}, token)
      .then(setThreadMessages)
      .catch(() => setThreadMessages([]));
  }, [token, activeThreadUserId]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (q && !u.full_name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, userSearch, roleFilter]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCategory !== "all" && p.category !== prodCategory) return false;
      if (prodVisibility === "visible" && !p.is_active) return false;
      if (prodVisibility === "hidden" && p.is_active) return false;
      if (q && !p.title.toLowerCase().includes(q) && !(p.seller_name || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, prodSearch, prodCategory, prodVisibility]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== "all" && o.status !== orderStatusFilter) return false;
      if (
        q &&
        !String(o.id).includes(q) &&
        !(o.buyer_name || "").toLowerCase().includes(q) &&
        !(o.buyer_email || "").toLowerCase().includes(q) &&
        !o.shipping_address.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredReviews = useMemo(() => {
    const q = revSearch.trim().toLowerCase();
    return reviews.filter((r) => {
      if (revStar !== "all" && r.rating !== Number(revStar)) return false;
      if (
        q &&
        !r.product_title.toLowerCase().includes(q) &&
        !r.buyer_name.toLowerCase().includes(q) &&
        !r.seller_name.toLowerCase().includes(q) &&
        !r.comment.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reviews, revSearch, revStar]);

  const filteredNotifications = useMemo(() => {
    const q = bcSearch.trim().toLowerCase();
    if (!q) return notifications;
    return notifications.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.recipient_name.toLowerCase().includes(q) ||
        n.recipient_email.toLowerCase().includes(q)
    );
  }, [notifications, bcSearch]);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const pagedUsers = filteredUsers.slice((userPage - 1) * PAGE_SIZE, userPage * PAGE_SIZE);

  const totalProdPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const pagedProducts = filteredProducts.slice((prodPage - 1) * PAGE_SIZE, prodPage * PAGE_SIZE);

  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const pagedOrders = filteredOrders.slice((orderPage - 1) * PAGE_SIZE, orderPage * PAGE_SIZE);

  const totalRevPages = Math.max(1, Math.ceil(filteredReviews.length / PAGE_SIZE));
  const pagedReviews = filteredReviews.slice((revPage - 1) * PAGE_SIZE, revPage * PAGE_SIZE);

  const totalBcPages = Math.max(1, Math.ceil(filteredNotifications.length / PAGE_SIZE));
  const pagedNotifications = filteredNotifications.slice((bcPage - 1) * PAGE_SIZE, bcPage * PAGE_SIZE);

  const filteredComplaints = useMemo(() => {
    const q = compSearch.trim().toLowerCase();
    return complaints.filter((c) => {
      if (compStatusFilter !== "all" && c.status !== compStatusFilter) return false;
      if (
        q &&
        !String(c.order_id).includes(q) &&
        !c.subject.toLowerCase().includes(q) &&
        !c.buyer_name.toLowerCase().includes(q) &&
        !c.seller_name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [complaints, compSearch, compStatusFilter]);

  const totalCompPages = Math.max(1, Math.ceil(filteredComplaints.length / PAGE_SIZE));
  const pagedComplaints = filteredComplaints.slice((compPage - 1) * PAGE_SIZE, compPage * PAGE_SIZE);

  const toggleUser = async (id: number) => {
    if (!token) return;
    const updated = await apiFetch<User>(`/api/admin/users/${id}/toggle`, { method: "PATCH" }, token);
    setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const errs: Record<string, string> = {};
    if (!newEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      errs.email = "Valid email is required.";
    }
    if (newName.trim().length < 2) errs.name = "Full name must be at least 2 characters.";
    if (newPassword.length < 6) errs.password = "Password must be at least 6 characters.";
    if (newRole === "seller" && newStore.trim().length < 2) {
      errs.store = "Store name is required for sellers.";
    }
    setUserFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingUser(true);
    try {
      const created = await apiFetch<User>(
        "/api/admin/users",
        {
          method: "POST",
          body: JSON.stringify({
            email: newEmail.trim(),
            full_name: newName.trim(),
            password: newPassword,
            role: newRole,
            store_name: newRole === "seller" ? newStore.trim() : null,
          }),
        },
        token
      );
      setUsers((prev) => [created, ...prev]);
      setShowCreateUser(false);
      setNewEmail("");
      setNewName("");
      setNewPassword("");
      setNewRole("buyer");
      setNewStore("");
      setFeedback(`Created user ${created.email} (${created.role}).`);
    } catch (err) {
      setUserFormErrors({ email: err instanceof Error ? err.message : "Could not create user" });
    } finally {
      setSavingUser(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!token || !deletingUser) return;
    await apiFetch(`/api/admin/users/${deletingUser.id}`, { method: "DELETE" }, token);
    setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id));
    setFeedback(`Deleted user ${deletingUser.email}.`);
    setDeletingUser(null);
  };

  const toggleProduct = async (id: number) => {
    if (!token) return;
    const updated = await apiFetch<Product>(`/api/admin/products/${id}/toggle`, { method: "PATCH" }, token);
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, is_active: updated.is_active } : p)));
  };

  const handleConfirmDeleteProduct = async () => {
    if (!token || !deletingProduct) return;
    await apiFetch(`/api/admin/products/${deletingProduct.id}`, { method: "DELETE" }, token);
    setProducts((prev) => prev.filter((p) => p.id !== deletingProduct.id));
    setFeedback(`Deleted listing "${deletingProduct.title}".`);
    setDeletingProduct(null);
  };

  const handleConfirmDeleteReview = async () => {
    if (!token || !deletingReview) return;
    await apiFetch(`/api/admin/reviews/${deletingReview.id}`, { method: "DELETE" }, token);
    setReviews((prev) => prev.filter((r) => r.id !== deletingReview.id));
    setFeedback(`Deleted review #${deletingReview.id}.`);
    setDeletingReview(null);
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const errs: Record<string, string> = {};
    if (bcTitle.trim().length < 2) errs.title = "Title must be at least 2 characters.";
    if (bcBody.trim().length < 3) errs.body = "Message must be at least 3 characters.";
    if (bcTarget === "user" && !bcUserId) errs.userId = "Select a target user.";
    setBcErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSendingBc(true);
    try {
      const res = await apiFetch<{ sent_count: number }>(
        "/api/admin/notifications/broadcast",
        {
          method: "POST",
          body: JSON.stringify({
            target: bcTarget,
            user_id: bcTarget === "user" ? Number(bcUserId) : null,
            title: bcTitle.trim(),
            body: bcBody.trim(),
          }),
        },
        token
      );
      const refreshed = await apiFetch<AdminNotification[]>("/api/admin/notifications", {}, token).catch(() => []);
      setNotifications(refreshed);
      setBcTitle("");
      setBcBody("");
      setShowBroadcastModal(false);
      setFeedback(`Notification sent to ${res.sent_count} user(s).`);
    } finally {
      setSendingBc(false);
    }
  };

  const handleSaveResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !resolvingComplaint) return;
    const updated = await apiFetch<Complaint>(
      `/api/complaints/${resolvingComplaint.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status: resStatus, admin_note: resNote.trim() }),
      },
      token
    );
    setComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setResolvingComplaint(null);
    setFeedback(`Updated complaint #${updated.id} to ${updated.status}.`);
  };

  const handleContactSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !contactingComplaint) return;
    if (sellerMsg.trim().length < 3) {
      setSellerMsgErr("Message must be at least 3 characters.");
      return;
    }
    setSellerMsgErr("");
    await apiFetch(
      `/api/complaints/${contactingComplaint.id}/contact-seller`,
      {
        method: "POST",
        body: JSON.stringify({ message: sellerMsg.trim() }),
      },
      token
    );
    setContactingComplaint(null);
    setSellerMsg("");
    apiFetch<Thread[]>("/api/messages/threads", {}, token).then(setThreads).catch(() => {});
    setFeedback(`Sent message to seller ${contactingComplaint.seller_name}.`);
  };

  const handleSendAdminMessage = async (e: React.FormEvent) => {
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

  if (!ready || loading) return <div className="w-full p-8 text-slate-500">Loading Admin Dashboard...</div>;

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Admin Access Required</h1>
        <Link href="/login" className="mt-4 inline-block">
          <Button>Sign In as Admin</Button>
        </Link>
      </div>
    );
  }

  const userColumns: TableColumn<User>[] = [
    {
      key: "name",
      header: "User",
      render: (u) => (
        <div>
          <p className="font-semibold text-slate-900">{u.full_name}</p>
          <p className="text-xs text-slate-500">{u.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
            u.role === "admin"
              ? "bg-violet-100 text-[#5B21B6]"
              : u.role === "seller"
              ? "bg-indigo-50 text-indigo-700"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          {u.role}
        </span>
      ),
    },
    {
      key: "activity",
      header: "DB Activity",
      render: (u) => (
        <span className="text-xs text-slate-600">
          {u.role === "seller" ? `${u.products_count ?? 0} listings` : `${u.orders_count ?? 0} orders`}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            u.is_active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          {u.is_active ? "Active" : "Suspended"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (u) => (
        <ActionMenu
          items={[
            { label: "View Details", onClick: () => setViewingUser(u) },
            ...(u.id !== user.id
              ? [
                  {
                    label: u.is_active ? "Suspend User" : "Activate User",
                    onClick: () => setTogglingUser(u),
                  },
                  { label: "Delete User", onClick: () => setDeletingUser(u), danger: true },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  const productColumns: TableColumn<Product>[] = [
    {
      key: "title",
      header: "Listing",
      render: (p) => (
        <div>
          <p className="font-semibold text-slate-900">{p.title}</p>
          <p className="text-xs text-slate-500">
            {p.category} {p.seller_name ? `• ${p.seller_name}` : ""}
          </p>
        </div>
      ),
    },
    { key: "price", header: "Price", render: (p) => <span className="font-bold">{formatPrice(p.price, p.currency)}</span> },
    {
      key: "orders",
      header: "Orders",
      render: (p) => <span className="text-xs font-semibold text-slate-700">{p.orders_count ?? 0} orders</span>,
    },
    {
      key: "status",
      header: "Visibility",
      render: (p) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            p.is_active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          {p.is_active ? "Visible" : "Hidden"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (p) => (
        <ActionMenu
          items={[
            { label: "View Details", onClick: () => setViewingProduct(p) },
            {
              label: p.is_active ? "Hide Listing" : "Make Visible",
              onClick: () => setTogglingProduct(p),
            },
            { label: "Delete Listing", onClick: () => setDeletingProduct(p), danger: true },
          ]}
        />
      ),
    },
  ];

  const orderColumns: TableColumn<Order>[] = [
    { key: "id", header: "Order", render: (o) => <span className="font-bold">#{o.id}</span> },
    {
      key: "buyer",
      header: "Buyer",
      render: (o) => (
        <div>
          <p className="text-xs font-semibold text-slate-900">{o.buyer_name || `User #${o.buyer_id}`}</p>
          {o.buyer_email && <p className="text-[11px] text-slate-500">{o.buyer_email}</p>}
        </div>
      ),
    },
    { key: "address", header: "Shipping", render: (o) => <span className="text-xs text-slate-500">{o.shipping_address}</span> },
    {
      key: "status",
      header: "Status",
      render: (o) => (
        <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-[#5B21B6]">
          {o.status}
        </span>
      ),
    },
    { key: "total", header: "Total", render: (o) => <span className="font-bold">{formatPrice(o.total_amount, o.currency)}</span> },
    {
      key: "actions",
      header: "Actions",
      render: (o) => (
        <ActionMenu
          items={[{ label: "View Details", onClick: () => setViewingOrder(o) }]}
        />
      ),
    },
  ];

  return (
    <DashboardShell
      portalTitle="ShopAI Control"
      portalSubtitle="Superadmin Portal"
      activeId={activeTab}
      onSelect={setActiveTab}
      items={[
        { id: "overview", label: "Overview & AI Insights" },
        { id: "users", label: "User Management" },
        { id: "products", label: "Listings Moderation" },
        { id: "orders", label: "All Orders" },
        { id: "complaints", label: "Complaints" },
        { id: "messages", label: "Messages" },
        { id: "reviews", label: "Reviews Moderation" },
        { id: "broadcast", label: "Broadcast Notifications" },
      ]}
    >
      {feedback && (
        <div className="mb-5 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} className="hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {activeTab === "overview" && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatCard
              label="Total Revenue"
              value={`$${orders.reduce((sum, o) => sum + o.total_amount, 0).toFixed(2)}`}
            />
            <StatCard label="Total Orders" value={orders.length} />
            <StatCard label="Products" value={products.length} />
            <StatCard label="Registered Users" value={users.length} />
          </div>

          {analytics && (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Total User Subscriptions" subtitle="Cumulative user signups from database" />
                  <div className="p-5">
                    <UserSignupsChart data={analytics.user_signups} />
                  </div>
                </Card>

                <Card>
                  <CardHeader title="Users by Role" subtitle="Customers vs Sellers distribution" />
                  <div className="p-5">
                    <UsersByRoleChart roles={analytics.users_by_role} />
                  </div>
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Orders by Status" subtitle="Live breakdown from orders table" />
                  <div className="p-5 space-y-3">
                    {Object.entries(analytics.orders_by_status).map(([st, cnt]) => {
                      const maxOrders = Math.max(1, ...Object.values(analytics.orders_by_status));
                      const pct = Math.round((cnt / maxOrders) * 100);
                      return (
                        <div key={st} className="space-y-1 text-xs">
                          <div className="flex justify-between font-semibold">
                            <span className="capitalize text-slate-700">{st}</span>
                            <span className="text-slate-900">{cnt}</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-[#5B21B6]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>

                <Card>
                  <CardHeader title="Top Categories" subtitle="Listings & revenue by category" />
                  <div className="p-5 space-y-3">
                    {analytics.categories_breakdown.map((cat) => {
                      const maxCnt = Math.max(1, ...analytics.categories_breakdown.map((c) => c.count));
                      const pct = Math.round((cat.count / maxCnt) * 100);
                      return (
                        <div key={cat.category} className="space-y-1 text-xs">
                          <div className="flex justify-between font-semibold">
                            <span className="text-slate-700">{cat.category}</span>
                            <span className="text-slate-900">
                              {cat.count} items • ${cat.revenue.toFixed(2)}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-[#4F46E5]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </div>
            </>
          )}

          {insights ? (
            <Card className="border-violet-200 bg-violet-50/60 p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <SparklesIcon className="h-4 w-4 text-[#5B21B6]" />
                  AI Executive Insights
                </h2>
                <span className="rounded-full bg-[#5B21B6] px-2.5 py-0.5 text-xs font-semibold text-white">
                  {insights.provider}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{insights.summary}</p>
            </Card>
          ) : (
            <Card className="border-violet-200 bg-violet-50/40 p-6">
              <p className="flex items-center gap-2 text-xs font-semibold text-[#5B21B6]">
                <SparklesIcon className="h-4 w-4" />
                Generating AI Executive Insights...
              </p>
            </Card>
          )}
        </div>
      )}

      {activeTab === "users" && (
        <Card>
          <CardHeader
            title={`User Management (${filteredUsers.length})`}
            subtitle="Search, filter, create, view details, suspend, or remove accounts"
            action={
              <Button size="sm" onClick={() => setShowCreateUser(true)}>
                + Add User
              </Button>
            }
          />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                  placeholder="Search by name or email..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <Dropdown
                value={roleFilter}
                onChange={(v) => {
                  setRoleFilter(v);
                  setUserPage(1);
                }}
                options={[
                  { label: "All Roles", value: "all" },
                  { label: "Buyers", value: "buyer" },
                  { label: "Sellers", value: "seller" },
                  { label: "Admins", value: "admin" },
                ]}
              />
            </div>

            <Table columns={userColumns} data={pagedUsers} keyExtractor={(u) => u.id} emptyText="No matching users found." />
            <Pagination page={userPage} totalPages={totalUserPages} onPageChange={setUserPage} />
          </div>
        </Card>
      )}

      {activeTab === "products" && (
        <Card>
          <CardHeader title={`Listings Moderation (${filteredProducts.length})`} subtitle="Search, filter, inspect, and moderate listings" />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={prodSearch}
                  onChange={(e) => {
                    setProdSearch(e.target.value);
                    setProdPage(1);
                  }}
                  placeholder="Search title or seller..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Dropdown
                  value={prodCategory}
                  onChange={(v) => {
                    setProdCategory(v);
                    setProdPage(1);
                  }}
                  options={[
                    { label: "All Categories", value: "all" },
                    { label: "Electronics", value: "Electronics" },
                    { label: "Fashion", value: "Fashion" },
                    { label: "Home & Living", value: "Home & Living" },
                    { label: "Sports & Outdoors", value: "Sports & Outdoors" },
                    { label: "Books", value: "Books" },
                    { label: "Services", value: "Services" },
                  ]}
                />
                <Dropdown
                  value={prodVisibility}
                  onChange={(v) => {
                    setProdVisibility(v);
                    setProdPage(1);
                  }}
                  options={[
                    { label: "All Status", value: "all" },
                    { label: "Visible", value: "visible" },
                    { label: "Hidden", value: "hidden" },
                  ]}
                />
              </div>
            </div>

            <Table columns={productColumns} data={pagedProducts} keyExtractor={(p) => p.id} emptyText="No matching listings." />
            <Pagination page={prodPage} totalPages={totalProdPages} onPageChange={setProdPage} />
          </div>
        </Card>
      )}

      {activeTab === "orders" && (
        <Card>
          <CardHeader title={`Platform Orders (${filteredOrders.length})`} subtitle="Monitor platform orders and inspect progress" />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrderPage(1);
                  }}
                  placeholder="Search Order #, buyer, or address..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <Dropdown
                value={orderStatusFilter}
                onChange={(v) => {
                  setOrderStatusFilter(v);
                  setOrderPage(1);
                }}
                options={[
                  { label: "All Statuses", value: "all" },
                  { label: "Pending", value: "pending" },
                  { label: "Confirmed", value: "confirmed" },
                  { label: "Shipped", value: "shipped" },
                  { label: "Delivered", value: "delivered" },
                  { label: "Cancelled", value: "cancelled" },
                ]}
              />
            </div>

            <Table columns={orderColumns} data={pagedOrders} keyExtractor={(o) => o.id} emptyText="No matching orders." />
            <Pagination page={orderPage} totalPages={totalOrderPages} onPageChange={setOrderPage} />
          </div>
        </Card>
      )}

      {activeTab === "complaints" && (
        <Card>
          <CardHeader title={`Customer Complaints (${filteredComplaints.length})`} subtitle="Investigate order issues, contact sellers, and update resolutions" />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={compSearch}
                  onChange={(e) => {
                    setCompSearch(e.target.value);
                    setCompPage(1);
                  }}
                  placeholder="Search Order #, subject, buyer, or seller..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <Dropdown
                value={compStatusFilter}
                onChange={(v) => {
                  setCompStatusFilter(v);
                  setCompPage(1);
                }}
                options={[
                  { label: "All Statuses", value: "all" },
                  { label: "Open", value: "open" },
                  { label: "Investigating", value: "investigating" },
                  { label: "Resolved", value: "resolved" },
                  { label: "Rejected", value: "rejected" },
                ]}
              />
            </div>

            <Table
              columns={[
                {
                  key: "subject",
                  header: "Complaint",
                  render: (c) => (
                    <div>
                      <p className="font-semibold text-slate-900">
                        #{c.id} — {c.subject}
                      </p>
                      <p className="text-xs text-slate-500">Order #{c.order_id} (${c.order_total.toFixed(2)})</p>
                    </div>
                  ),
                },
                {
                  key: "parties",
                  header: "Buyer / Seller",
                  render: (c) => (
                    <div className="text-xs">
                      <p className="font-semibold text-slate-900">Buyer: {c.buyer_name}</p>
                      <p className="text-slate-500">Seller: {c.seller_name}</p>
                    </div>
                  ),
                },
                {
                  key: "status",
                  header: "Status",
                  render: (c) => (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        c.status === "resolved"
                          ? "bg-emerald-50 text-emerald-700"
                          : c.status === "rejected"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {c.status}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "Actions",
                  render: (c) => (
                    <ActionMenu
                      items={[
                        { label: "View Details", onClick: () => setViewingComplaint(c) },
                        {
                          label: "Update Resolution",
                          onClick: () => {
                            setResolvingComplaint(c);
                            setResStatus(c.status);
                            setResNote(c.admin_note);
                          },
                        },
                        ...(c.seller_id
                          ? [
                              {
                                label: "Contact Seller",
                                onClick: () => {
                                  setContactingComplaint(c);
                                  setSellerMsg("");
                                  setSellerMsgErr("");
                                },
                              },
                            ]
                          : []),
                      ]}
                    />
                  ),
                },
              ]}
              data={pagedComplaints}
              keyExtractor={(c) => c.id}
              emptyText="No customer complaints."
            />
            <Pagination page={compPage} totalPages={totalCompPages} onPageChange={setCompPage} />
          </div>
        </Card>
      )}

      {activeTab === "messages" && (
        <Card>
          <CardHeader title="Seller &amp; Support Messages" subtitle="View replies from sellers and follow up on complaints" />
          <div className="p-4">
            {threads.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No message threads yet. Use Contact Seller on a complaint to start a thread.
              </p>
            ) : (
              <div className="grid min-h-[420px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 md:grid-cols-3">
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
                  <form noValidate onSubmit={handleSendAdminMessage} className="flex gap-2 border-t border-slate-200 p-3">
                    <input
                      type="text"
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder="Reply to seller..."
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

      {activeTab === "reviews" && (
        <Card>
          <CardHeader title={`Reviews Moderation (${filteredReviews.length})`} subtitle="Inspect and remove spam or abusive reviews" />
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={revSearch}
                  onChange={(e) => {
                    setRevSearch(e.target.value);
                    setRevPage(1);
                  }}
                  placeholder="Search product, buyer, seller, or comment..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
                />
              </div>
              <Dropdown
                value={revStar}
                onChange={(v) => {
                  setRevStar(v);
                  setRevPage(1);
                }}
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

            <Table
              columns={[
                {
                  key: "product",
                  header: "Product & Seller",
                  render: (r) => (
                    <div>
                      <p className="font-semibold text-slate-900">{r.product_title}</p>
                      <p className="text-xs text-slate-500">Seller: {r.seller_name}</p>
                    </div>
                  ),
                },
                {
                  key: "buyer",
                  header: "Reviewer",
                  render: (r) => (
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{r.buyer_name}</p>
                      <StarRating value={r.rating} size="sm" />
                    </div>
                  ),
                },
                {
                  key: "comment",
                  header: "Comment",
                  render: (r) => <span className="text-xs text-slate-600">{r.comment || "Rating only"}</span>,
                },
                {
                  key: "action",
                  header: "Actions",
                  render: (r) => (
                    <ActionMenu items={[{ label: "Delete Review", onClick: () => setDeletingReview(r), danger: true }]} />
                  ),
                },
              ]}
              data={pagedReviews}
              keyExtractor={(r) => r.id}
              emptyText="No matching reviews."
            />
            <Pagination page={revPage} totalPages={totalRevPages} onPageChange={setRevPage} />
          </div>
        </Card>
      )}

      {activeTab === "broadcast" && (
        <Card>
          <CardHeader
            title={`Dispatched Notifications (${filteredNotifications.length})`}
            subtitle="History of notifications sent to users"
            action={
              <Button size="sm" onClick={() => setShowBroadcastModal(true)}>
                + Send Notification
              </Button>
            }
          />
          <div className="p-4 space-y-4">
            <div className="relative max-w-sm">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={bcSearch}
                onChange={(e) => {
                  setBcSearch(e.target.value);
                  setBcPage(1);
                }}
                placeholder="Search recipient, title, or message..."
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
              />
            </div>

            <Table
              columns={[
                {
                  key: "recipient",
                  header: "Recipient",
                  render: (n) => (
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{n.recipient_name}</p>
                      <p className="text-[11px] text-slate-500">{n.recipient_email}</p>
                    </div>
                  ),
                },
                {
                  key: "title",
                  header: "Notification",
                  render: (n) => (
                    <div>
                      <p className="text-xs font-bold text-slate-900">{n.title}</p>
                      <p className="line-clamp-1 text-xs text-slate-500">{n.body}</p>
                    </div>
                  ),
                },
                {
                  key: "read",
                  header: "Status",
                  render: (n) => (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        n.is_read ? "bg-slate-100 text-slate-600" : "bg-violet-50 text-[#5B21B6]"
                      }`}
                    >
                      {n.is_read ? "Read" : "Unread"}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "Actions",
                  render: (n) => (
                    <ActionMenu items={[{ label: "View Details", onClick: () => setViewingNotification(n) }]} />
                  ),
                },
              ]}
              data={pagedNotifications}
              keyExtractor={(n) => n.id}
              emptyText="No notifications dispatched yet."
            />
            <Pagination page={bcPage} totalPages={totalBcPages} onPageChange={setBcPage} />
          </div>
        </Card>
      )}

      {/* Create User Modal */}
      <Modal open={showCreateUser} onClose={() => setShowCreateUser(false)} title="Create New User">
        <form noValidate onSubmit={handleCreateUser} className="space-y-4">
          <Input label="Full Name" value={newName} error={userFormErrors.name} onChange={(e) => setNewName(e.target.value)} placeholder="Sara Tesfaye" />
          <Input label="Email" type="email" value={newEmail} error={userFormErrors.email} onChange={(e) => setNewEmail(e.target.value)} placeholder="user@shopai.com" />
          <Input label="Password" type="password" value={newPassword} error={userFormErrors.password} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimum 6 characters" />
          <Dropdown
            label="Role"
            fullWidth
            value={newRole}
            onChange={(v) => setNewRole(v as UserRole)}
            options={[
              { label: "Buyer", value: "buyer" },
              { label: "Seller", value: "seller" },
              { label: "Admin", value: "admin" },
            ]}
          />
          {newRole === "seller" && (
            <Input label="Store Name" value={newStore} error={userFormErrors.store} onChange={(e) => setNewStore(e.target.value)} placeholder="Sara Tech Store" />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowCreateUser(false)}>Cancel</Button>
            <Button type="submit" disabled={savingUser}>{savingUser ? "Creating..." : "Create User"}</Button>
          </div>
        </form>
      </Modal>

      {/* Send Broadcast Notification Modal */}
      <Modal open={showBroadcastModal} onClose={() => setShowBroadcastModal(false)} title="Send Notification">
        <form noValidate onSubmit={handleSendBroadcast} className="space-y-4">
          <Dropdown
            label="Target Audience"
            fullWidth
            value={bcTarget}
            onChange={setBcTarget}
            options={[
              { label: "All Active Users", value: "all" },
              { label: "All Buyers (Customers)", value: "buyers" },
              { label: "All Sellers (Vendors)", value: "sellers" },
              { label: "Specific User", value: "user" },
            ]}
          />
          {bcTarget === "user" && (
            <div>
              <Dropdown
                label="Select User"
                fullWidth
                value={bcUserId}
                onChange={setBcUserId}
                placeholder="Choose a user..."
                options={users.map((u) => ({ label: `${u.full_name} (${u.email})`, value: String(u.id) }))}
              />
              {bcErrors.userId && <p className="mt-1 text-[11px] font-medium text-rose-600">{bcErrors.userId}</p>}
            </div>
          )}
          <Input label="Notification Title" value={bcTitle} error={bcErrors.title} onChange={(e) => setBcTitle(e.target.value)} placeholder="e.g. Weekend Flash Deals Live!" />
          <Textarea label="Message" rows={3} value={bcBody} error={bcErrors.body} onChange={(e) => setBcBody(e.target.value)} placeholder="Write your announcement..." />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowBroadcastModal(false)}>Cancel</Button>
            <Button type="submit" disabled={sendingBc}>{sendingBc ? "Sending..." : "Send Notification"}</Button>
          </div>
        </form>
      </Modal>

      {/* User Details Modal */}
      <Modal open={Boolean(viewingUser)} onClose={() => setViewingUser(null)} title="User Details" maxWidth="max-w-md">
        {viewingUser && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
              <div>
                <p className="text-slate-500">Full Name</p>
                <p className="font-bold text-slate-900">{viewingUser.full_name}</p>
              </div>
              <div>
                <p className="text-slate-500">Role</p>
                <p className="font-bold capitalize text-[#5B21B6]">{viewingUser.role}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-500">Email</p>
                <p className="font-semibold text-slate-900">{viewingUser.email}</p>
              </div>
              {viewingUser.store_name && (
                <div className="col-span-2">
                  <p className="text-slate-500">Store Name</p>
                  <p className="font-semibold text-slate-900">{viewingUser.store_name}</p>
                </div>
              )}
              <div>
                <p className="text-slate-500">Status</p>
                <p className={`font-bold ${viewingUser.is_active ? "text-emerald-700" : "text-rose-700"}`}>
                  {viewingUser.is_active ? "Active" : "Suspended"}
                </p>
              </div>
              <div>
                <p className="text-slate-500">DB Activity</p>
                <p className="font-bold text-slate-900">
                  {viewingUser.role === "seller"
                    ? `${viewingUser.products_count ?? 0} listings`
                    : `${viewingUser.orders_count ?? 0} orders`}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-500">Joined</p>
                <p className="font-medium text-slate-700">{new Date(viewingUser.created_at).toLocaleString()}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => setViewingUser(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Listing Details Modal */}
      <Modal open={Boolean(viewingProduct)} onClose={() => setViewingProduct(null)} title={viewingProduct?.title || "Listing Details"}>
        {viewingProduct && (
          <div className="space-y-4 text-sm">
            {viewingProduct.image_url && (
              <img src={viewingProduct.image_url} alt={viewingProduct.title} className="h-48 w-full rounded-2xl object-cover" />
            )}
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="text-slate-500">Seller</p>
                <p className="font-bold text-slate-900">{viewingProduct.seller_name || `Seller #${viewingProduct.seller_id}`}</p>
              </div>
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
              <div>
                <p className="text-slate-500">Rating</p>
                <p className="font-bold text-amber-600">
                  {viewingProduct.avg_rating ? `${viewingProduct.avg_rating} ★ (${viewingProduct.review_count})` : "No reviews"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-xl border border-violet-200 bg-violet-50/60 p-3.5 text-center text-xs">
              <div>
                <p className="text-slate-500">Customers Ordered</p>
                <p className="text-base font-extrabold text-[#5B21B6]">{viewingProduct.orders_count ?? 0}</p>
              </div>
              <div>
                <p className="text-slate-500">Units Sold</p>
                <p className="text-base font-extrabold text-slate-900">{viewingProduct.units_sold ?? 0}</p>
              </div>
              <div>
                <p className="text-slate-500">Total Revenue</p>
                <p className="text-base font-extrabold text-emerald-700">${(viewingProduct.revenue ?? 0).toFixed(2)}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Description</p>
              <p className="mt-1 text-slate-700">{viewingProduct.description}</p>
            </div>

            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => setViewingProduct(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Order Details + Progress Modal (Read-only for Admin) */}
      <Modal open={Boolean(viewingOrder)} onClose={() => setViewingOrder(null)} title={`Order #${viewingOrder?.id || ""} Details`}>
        {viewingOrder && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div>
                <p className="text-slate-500">Buyer</p>
                <p className="font-bold text-slate-900">{viewingOrder.buyer_name || `User #${viewingOrder.buyer_id}`}</p>
                {viewingOrder.buyer_email && <p className="text-slate-500">{viewingOrder.buyer_email}</p>}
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

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Order Progress</p>
              <OrderProgressMini status={viewingOrder.status} />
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
                  <span className="font-bold text-slate-900">{formatPrice(item.quantity * item.unit_price, viewingOrder.currency)}</span>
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

      {/* Notification Details Modal */}
      <Modal open={Boolean(viewingNotification)} onClose={() => setViewingNotification(null)} title="Notification Details" maxWidth="max-w-md">
        {viewingNotification && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div className="col-span-2">
                <p className="text-slate-500">Recipient</p>
                <p className="font-bold text-slate-900">
                  {viewingNotification.recipient_name} ({viewingNotification.recipient_email})
                </p>
              </div>
              <div>
                <p className="text-slate-500">Status</p>
                <p className="font-bold text-[#5B21B6]">{viewingNotification.is_read ? "Read" : "Unread"}</p>
              </div>
              <div>
                <p className="text-slate-500">Dispatched</p>
                <p className="font-medium text-slate-700">{new Date(viewingNotification.created_at).toLocaleString()}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Title</p>
              <p className="mt-1 font-bold text-slate-900">{viewingNotification.title}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Message</p>
              <p className="mt-1 text-slate-700">{viewingNotification.body}</p>
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => setViewingNotification(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Complaint Details Modal */}
      <Modal open={Boolean(viewingComplaint)} onClose={() => setViewingComplaint(null)} title={`Complaint #${viewingComplaint?.id || ""}`}>
        {viewingComplaint && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div>
                <p className="text-slate-500">Order</p>
                <p className="font-bold text-slate-900">
                  Order #{viewingComplaint.order_id} (${viewingComplaint.order_total.toFixed(2)})
                </p>
              </div>
              <div>
                <p className="text-slate-500">Status</p>
                <p className="font-bold uppercase text-[#5B21B6]">{viewingComplaint.status}</p>
              </div>
              <div>
                <p className="text-slate-500">Buyer</p>
                <p className="font-semibold text-slate-900">{viewingComplaint.buyer_name}</p>
              </div>
              <div>
                <p className="text-slate-500">Seller</p>
                <p className="font-semibold text-slate-900">{viewingComplaint.seller_name}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Subject</p>
              <p className="mt-1 font-bold text-slate-900">{viewingComplaint.subject}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Description</p>
              <p className="mt-1 text-slate-700">{viewingComplaint.description}</p>
            </div>
            {viewingComplaint.admin_note && (
              <div className="rounded-xl bg-violet-50 p-3 text-xs text-slate-800">
                <span className="font-bold text-[#5B21B6]">Resolution Note: </span>
                {viewingComplaint.admin_note}
              </div>
            )}
            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => setViewingComplaint(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Update Complaint Resolution Modal */}
      <Modal
        open={Boolean(resolvingComplaint)}
        onClose={() => setResolvingComplaint(null)}
        title={`Update Resolution — Complaint #${resolvingComplaint?.id || ""}`}
      >
        <form noValidate onSubmit={handleSaveResolution} className="space-y-4">
          <Dropdown
            label="Resolution Status"
            fullWidth
            value={resStatus}
            onChange={(v) => setResStatus(v as Complaint["status"])}
            options={[
              { label: "Open", value: "open" },
              { label: "Investigating", value: "investigating" },
              { label: "Resolved", value: "resolved" },
              { label: "Rejected", value: "rejected" },
            ]}
          />
          <Textarea
            label="Resolution Note (visible to buyer)"
            rows={3}
            value={resNote}
            onChange={(e) => setResNote(e.target.value)}
            placeholder="Explain the action taken or refund/replacement details..."
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setResolvingComplaint(null)}>Cancel</Button>
            <Button type="submit">Save Resolution</Button>
          </div>
        </form>
      </Modal>

      {/* Contact Seller About Complaint Modal */}
      <Modal
        open={Boolean(contactingComplaint)}
        onClose={() => setContactingComplaint(null)}
        title={`Contact Seller — ${contactingComplaint?.seller_name || ""}`}
      >
        <form noValidate onSubmit={handleContactSeller} className="space-y-4">
          <p className="text-xs text-slate-600">
            Regarding <span className="font-bold">Order #{contactingComplaint?.order_id}</span> ({contactingComplaint?.subject}).
            This sends a direct message &amp; notification to the seller.
          </p>
          <Textarea
            label="Message to Seller"
            rows={4}
            value={sellerMsg}
            error={sellerMsgErr}
            onChange={(e) => setSellerMsg(e.target.value)}
            placeholder="Ask the seller to clarify, replace, or issue a refund..."
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setContactingComplaint(null)}>Cancel</Button>
            <Button type="submit">Send to Seller</Button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Modals */}
      <Modal open={Boolean(deletingUser)} onClose={() => setDeletingUser(null)} title="Delete User" maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to permanently delete{" "}
            <span className="font-bold text-slate-900">{deletingUser?.full_name}</span> ({deletingUser?.email})?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeletingUser(null)}>Cancel</Button>
            <Button type="button" variant="danger" onClick={handleConfirmDeleteUser}>Delete User</Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(deletingProduct)} onClose={() => setDeletingProduct(null)} title="Delete Listing" maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Permanently delete <span className="font-bold text-slate-900">{deletingProduct?.title}</span>?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeletingProduct(null)}>Cancel</Button>
            <Button type="button" variant="danger" onClick={handleConfirmDeleteProduct}>Delete Listing</Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(deletingReview)} onClose={() => setDeletingReview(null)} title="Delete Review" maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Permanently remove review by <span className="font-bold text-slate-900">{deletingReview?.buyer_name}</span> on{" "}
            <span className="font-semibold">{deletingReview?.product_title}</span>?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeletingReview(null)}>Cancel</Button>
            <Button type="button" variant="danger" onClick={handleConfirmDeleteReview}>Delete Review</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(togglingUser)}
        onClose={() => setTogglingUser(null)}
        title={togglingUser?.is_active ? "Suspend User" : "Activate User"}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to {togglingUser?.is_active ? "suspend" : "activate"}{" "}
            <span className="font-bold text-slate-900">{togglingUser?.full_name}</span>?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTogglingUser(null)}>Cancel</Button>
            <Button
              type="button"
              variant={togglingUser?.is_active ? "danger" : "primary"}
              onClick={async () => {
                if (togglingUser) {
                  await toggleUser(togglingUser.id);
                  setFeedback(`${togglingUser.is_active ? "Suspended" : "Activated"} ${togglingUser.email}.`);
                  setTogglingUser(null);
                }
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(togglingProduct)}
        onClose={() => setTogglingProduct(null)}
        title={togglingProduct?.is_active ? "Hide Listing" : "Make Listing Visible"}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {togglingProduct?.is_active ? "Hide" : "Show"}{" "}
            <span className="font-bold text-slate-900">{togglingProduct?.title}</span> on the marketplace?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTogglingProduct(null)}>Cancel</Button>
            <Button
              type="button"
              onClick={async () => {
                if (togglingProduct) {
                  await toggleProduct(togglingProduct.id);
                  setFeedback(`Updated visibility for "${togglingProduct.title}".`);
                  setTogglingProduct(null);
                }
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardShell>
  );
}
