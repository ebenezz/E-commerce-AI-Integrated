"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch, Order, Product, User, UserRole } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import {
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
  StatCard,
  Table,
  TableColumn,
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

const PAGE_SIZE = 8;

export default function AdminDashboardPage() {
  const { user, token, ready } = useApp();
  const [activeTab, setActiveTab] = useState("overview");
  const [insights, setInsights] = useState<AdminInsights | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [prodPage, setProdPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // User Management filters & pagination
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [userPage, setUserPage] = useState(1);
  const [feedback, setFeedback] = useState("");

  // Create User Modal
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("buyer");
  const [newStore, setNewStore] = useState("");
  const [userFormErrors, setUserFormErrors] = useState<Record<string, string>>({});
  const [savingUser, setSavingUser] = useState(false);

  // Edit User Modal
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("buyer");
  const [editStore, setEditStore] = useState("");
  const [editActive, setEditActive] = useState("true");

  // Delete Confirmation Modal
  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!user || !token || user.role !== "admin") {
      setLoading(false);
      return;
    }
    Promise.all([
      apiFetch<AdminInsights>("/api/ai/admin-insights", {}, token).catch(() => null),
      apiFetch<User[]>("/api/admin/users", {}, token).catch(() => []),
      apiFetch<Product[]>("/api/admin/products", {}, token).catch(() => []),
      apiFetch<Order[]>("/api/orders", {}, token).catch(() => []),
    ])
      .then(([ins, u, p, o]) => {
        setInsights(ins);
        setUsers(u);
        setProducts(p);
        setOrders(o);
      })
      .finally(() => setLoading(false));
  }, [ready, user, token]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (q && !u.full_name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [users, userSearch, roleFilter]);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const pagedUsers = filteredUsers.slice((userPage - 1) * PAGE_SIZE, userPage * PAGE_SIZE);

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

  const openEditUser = (u: User) => {
    setEditingUser(u);
    setEditName(u.full_name);
    setEditRole(u.role);
    setEditStore(u.store_name || "");
    setEditActive(u.is_active ? "true" : "false");
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingUser) return;
    setSavingUser(true);
    try {
      const updated = await apiFetch<User>(
        `/api/admin/users/${editingUser.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            full_name: editName.trim(),
            role: editRole,
            store_name: editRole === "seller" ? editStore.trim() : null,
            is_active: editActive === "true",
          }),
        },
        token
      );
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setEditingUser(null);
      setFeedback(`Updated ${updated.email}.`);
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
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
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
          {u.store_name && <p className="text-[11px] font-medium text-[#5B21B6]">Store: {u.store_name}</p>}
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
      render: (u) =>
        u.id === user.id ? (
          <span className="text-xs text-slate-400">Current Admin</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="outline" onClick={() => openEditUser(u)}>
              Edit
            </Button>
            <Button size="sm" variant={u.is_active ? "outline" : "secondary"} onClick={() => toggleUser(u.id)}>
              {u.is_active ? "Suspend" : "Activate"}
            </Button>
            <Button size="sm" variant="danger" onClick={() => setDeletingUser(u)}>
              Delete
            </Button>
          </div>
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
          <p className="text-xs text-slate-500">{p.category}</p>
        </div>
      ),
    },
    { key: "price", header: "Price", render: (p) => <span className="font-bold">${p.price.toFixed(2)}</span> },
    {
      key: "status",
      header: "Visibility",
      render: (p) => (
        <Button
          size="sm"
          variant={p.is_active ? "outline" : "danger"}
          onClick={() => toggleProduct(p.id)}
        >
          {p.is_active ? "Visible" : "Hidden"}
        </Button>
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
    { key: "status", header: "Status", render: (o) => <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-[#5B21B6] capitalize">{o.status}</span> },
    { key: "total", header: "Total", render: (o) => <span className="font-bold">${o.total_amount.toFixed(2)}</span> },
  ];

  const totalProdPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const pagedProducts = products.slice((prodPage - 1) * PAGE_SIZE, prodPage * PAGE_SIZE);

  return (
    <DashboardShell
      portalTitle="ShopAI Control"
      portalSubtitle="Superadmin Portal"
      activeId={activeTab}
      onSelect={setActiveTab}
      items={[
        { id: "overview", label: "Overview & AI Insights" },
        { id: "users", label: "User Management", badge: users.length },
        { id: "products", label: "Listings Moderation", badge: products.length },
        { id: "orders", label: "All Orders", badge: orders.length },
      ]}
      headerAction={
        <div className="flex items-center gap-2">
          {activeTab === "users" && (
            <Button size="sm" onClick={() => setShowCreateUser(true)}>
              + Add User
            </Button>
          )}
          <Link href="/">
            <Button variant="outline" size="sm">View Storefront</Button>
          </Link>
        </div>
      }
    >
      {feedback && (
        <div className="mb-5 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} className="hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {activeTab === "overview" && insights && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatCard label="Total Revenue" value={`$${insights.total_revenue.toFixed(2)}`} />
            <StatCard label="Total Orders" value={insights.total_orders} />
            <StatCard label="Products" value={insights.total_products} />
            <StatCard label="Registered Users" value={insights.total_users} />
          </div>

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
        </div>
      )}

      {activeTab === "users" && (
        <Card>
          <CardHeader
            title={`User Management (${filteredUsers.length})`}
            subtitle="Search, filter, create, edit roles, suspend, or remove accounts"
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
          <CardHeader title={`Listings Moderation (${products.length})`} subtitle="Show or hide marketplace listings" />
          <div className="p-4 space-y-3">
            <Table columns={productColumns} data={pagedProducts} keyExtractor={(p) => p.id} />
            <Pagination page={prodPage} totalPages={totalProdPages} onPageChange={setProdPage} />
          </div>
        </Card>
      )}

      {activeTab === "orders" && (
        <Card>
          <CardHeader title={`Platform Orders (${orders.length})`} subtitle="All buyer orders across sellers" />
          <div className="p-4">
            <Table columns={orderColumns} data={orders} keyExtractor={(o) => o.id} />
          </div>
        </Card>
      )}

      {/* Create User Modal */}
      <Modal open={showCreateUser} onClose={() => setShowCreateUser(false)} title="Create New User">
        <form noValidate onSubmit={handleCreateUser} className="space-y-4">
          <Input
            label="Full Name"
            value={newName}
            error={userFormErrors.name}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Sara Tesfaye"
          />
          <Input
            label="Email"
            type="email"
            value={newEmail}
            error={userFormErrors.email}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="user@shopai.com"
          />
          <Input
            label="Password"
            type="password"
            value={newPassword}
            error={userFormErrors.password}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 6 characters"
          />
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
            <Input
              label="Store Name"
              value={newStore}
              error={userFormErrors.store}
              onChange={(e) => setNewStore(e.target.value)}
              placeholder="Sara Tech Store"
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowCreateUser(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingUser}>
              {savingUser ? "Creating..." : "Create User"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal open={Boolean(editingUser)} onClose={() => setEditingUser(null)} title={`Edit User — ${editingUser?.email || ""}`}>
        <form noValidate onSubmit={handleSaveEditUser} className="space-y-4">
          <Input label="Full Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Dropdown
              label="Role"
              fullWidth
              value={editRole}
              onChange={(v) => setEditRole(v as UserRole)}
              options={[
                { label: "Buyer", value: "buyer" },
                { label: "Seller", value: "seller" },
                { label: "Admin", value: "admin" },
              ]}
            />
            <Dropdown
              label="Status"
              fullWidth
              value={editActive}
              onChange={setEditActive}
              options={[
                { label: "Active", value: "true" },
                { label: "Suspended", value: "false" },
              ]}
            />
          </div>
          {editRole === "seller" && (
            <Input label="Store Name" value={editStore} onChange={(e) => setEditStore(e.target.value)} />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingUser}>
              {savingUser ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal open={Boolean(deletingUser)} onClose={() => setDeletingUser(null)} title="Delete User" maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to permanently delete{" "}
            <span className="font-bold text-slate-900">{deletingUser?.full_name}</span> ({deletingUser?.email})?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeletingUser(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={handleConfirmDeleteUser}>
              Delete User
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardShell>
  );
}
