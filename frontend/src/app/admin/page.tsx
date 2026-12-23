"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, Product, User } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import {
  Button,
  Card,
  CardHeader,
  Pagination,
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

const PAGE_SIZE = 6;

export default function AdminDashboardPage() {
  const { user, token, ready } = useApp();
  const [insights, setInsights] = useState<AdminInsights | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [prodPage, setProdPage] = useState(1);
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
      render: (u) => <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize">{u.role}</span>,
    },
    {
      key: "status",
      header: "Action",
      render: (u) =>
        u.role === "admin" ? (
          <span className="text-xs text-slate-400">Protected</span>
        ) : (
          <Button
            size="sm"
            variant={u.is_active ? "outline" : "danger"}
            onClick={() => toggleUser(u.id)}
          >
            {u.is_active ? "Active" : "Suspended"}
          </Button>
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

  const totalProdPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const pagedProducts = products.slice((prodPage - 1) * PAGE_SIZE, prodPage * PAGE_SIZE);

  return (
    <div className="w-full px-4 py-8 space-y-8 sm:px-8 lg:px-12">
      <h1 className="text-2xl font-extrabold text-slate-900">Admin Analytics &amp; Moderation</h1>

      {insights && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatCard label="Total Revenue" value={`$${insights.total_revenue.toFixed(2)}`} />
            <StatCard label="Total Orders" value={insights.total_orders} />
            <StatCard label="Products" value={insights.total_products} />
            <StatCard label="Registered Users" value={insights.total_users} />
          </div>

          <Card className="border-violet-200 bg-violet-50/60 p-5">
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
        </>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Users (${users.length})`} subtitle="Manage buyer and seller accounts" />
          <div className="p-4">
            <Table columns={userColumns} data={users} keyExtractor={(u) => u.id} />
          </div>
        </Card>

        <Card>
          <CardHeader title={`Listings Moderation (${products.length})`} subtitle="Show or hide marketplace listings" />
          <div className="p-4 space-y-3">
            <Table columns={productColumns} data={pagedProducts} keyExtractor={(p) => p.id} />
            <Pagination page={prodPage} totalPages={totalProdPages} onPageChange={setProdPage} />
          </div>
        </Card>
      </div>
    </div>
  );
}
