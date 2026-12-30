"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch, Complaint, formatPrice, Order } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Button, Card, Dropdown, Input, Modal, SearchIcon, Textarea } from "@/components/ui";

const STEPS = [
  { key: "pending", label: "Order Placed", desc: "Awaiting confirmation" },
  { key: "confirmed", label: "Confirmed", desc: "Seller is preparing" },
  { key: "shipped", label: "Shipped", desc: "Out for delivery" },
  { key: "delivered", label: "Delivered", desc: "Completed" },
];

function OrderProgressTracker({ status }: Readonly<{ status: Order["status"] }>) {
  if (status === "cancelled") {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
        This order was cancelled.
      </div>
    );
  }

  const currentIdx = Math.max(0, STEPS.findIndex((s) => s.key === status));
  const progressPct = (currentIdx / (STEPS.length - 1)) * 100;

  return (
    <div className="py-2">
      <div className="relative hidden sm:block">
        <div className="absolute left-6 right-6 top-4 h-1 rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-[#5B21B6] transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="relative grid grid-cols-4 gap-2">
          {STEPS.map((step, idx) => {
            const done = idx < currentIdx;
            const active = idx === currentIdx;
            return (
              <div key={step.key} className="flex flex-col items-center text-center">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                    done
                      ? "border-[#5B21B6] bg-[#5B21B6] text-white"
                      : active
                      ? "border-[#5B21B6] bg-white text-[#5B21B6] ring-4 ring-violet-100"
                      : "border-slate-200 bg-white text-slate-400"
                  }`}
                >
                  {done ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    idx + 1
                  )}
                </div>
                <p className={`mt-2 text-xs font-bold ${done || active ? "text-slate-900" : "text-slate-400"}`}>
                  {step.label}
                </p>
                <p className="text-[11px] text-slate-500">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-0 sm:hidden">
        {STEPS.map((step, idx) => {
          const done = idx < currentIdx;
          const active = idx === currentIdx;
          const isLast = idx === STEPS.length - 1;
          return (
            <div key={step.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                    done
                      ? "border-[#5B21B6] bg-[#5B21B6] text-white"
                      : active
                      ? "border-[#5B21B6] bg-white text-[#5B21B6] ring-4 ring-violet-100"
                      : "border-slate-200 bg-white text-slate-400"
                  }`}
                >
                  {done ? "✓" : idx + 1}
                </div>
                {!isLast && <div className={`my-1 h-6 w-0.5 ${done ? "bg-[#5B21B6]" : "bg-slate-200"}`} />}
              </div>
              <div className="pb-3">
                <p className={`text-xs font-bold ${done || active ? "text-slate-900" : "text-slate-400"}`}>
                  {step.label}
                </p>
                <p className="text-[11px] text-slate-500">{step.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function OrdersPage() {
  const { token, ready, refreshNotifications } = useApp();
  const [activeTab, setActiveTab] = useState<"orders" | "complaints">("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [compSearch, setCompSearch] = useState("");
  const [compStatusFilter, setCompStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  // Complaint modal state
  const [complaintOrder, setComplaintOrder] = useState<Order | null>(null);
  const [compSubject, setCompSubject] = useState("");
  const [compDesc, setCompDesc] = useState("");
  const [compErrors, setCompErrors] = useState<Record<string, string>>({});
  const [submittingComp, setSubmittingComp] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!token) {
      setLoading(false);
      return;
    }
    Promise.all([
      apiFetch<Order[]>("/api/orders", {}, token).catch(() => []),
      apiFetch<Complaint[]>("/api/complaints/mine", {}, token).catch(() => []),
    ])
      .then(([ords, comps]) => {
        setOrders(ords);
        setComplaints(comps);
      })
      .finally(() => setLoading(false));
  }, [ready, token]);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !complaintOrder) return;
    const errs: Record<string, string> = {};
    if (compSubject.trim().length < 3) errs.subject = "Subject must be at least 3 characters.";
    if (compDesc.trim().length < 5) errs.description = "Description must be at least 5 characters.";
    setCompErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmittingComp(true);
    try {
      const created = await apiFetch<Complaint>(
        "/api/complaints",
        {
          method: "POST",
          body: JSON.stringify({
            order_id: complaintOrder.id,
            subject: compSubject.trim(),
            description: compDesc.trim(),
          }),
        },
        token
      );
      setComplaints((prev) => [created, ...prev]);
      setComplaintOrder(null);
      setCompSubject("");
      setCompDesc("");
      setActiveTab("complaints");
      refreshNotifications();
    } finally {
      setSubmittingComp(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (
        q &&
        !String(o.id).includes(q) &&
        !o.shipping_address.toLowerCase().includes(q) &&
        !o.items.some((i) => i.product_title.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const filteredComplaints = useMemo(() => {
    const q = compSearch.trim().toLowerCase();
    return complaints.filter((c) => {
      if (compStatusFilter !== "all" && c.status !== compStatusFilter) return false;
      if (
        q &&
        !String(c.order_id).includes(q) &&
        !c.subject.toLowerCase().includes(q) &&
        !c.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [complaints, compSearch, compStatusFilter]);

  if (!ready || loading) return <div className="w-full p-8 text-slate-500">Loading orders...</div>;

  if (!token) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to view your orders</h1>
        <Link href="/login" className="mt-4 inline-block">
          <Button>Sign In</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 space-y-6 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Orders &amp; Support</h1>
          <p className="text-xs text-slate-500">Track deliveries and manage order complaints</p>
        </div>

        <div className="inline-flex rounded-full bg-slate-200/70 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={`rounded-full px-4 py-2 transition ${
              activeTab === "orders" ? "bg-[#5B21B6] text-white shadow-sm" : "text-slate-700 hover:text-slate-900"
            }`}
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("complaints")}
            className={`rounded-full px-4 py-2 transition ${
              activeTab === "complaints" ? "bg-[#5B21B6] text-white shadow-sm" : "text-slate-700 hover:text-slate-900"
            }`}
          >
            My Complaints
          </button>
        </div>
      </div>

      {activeTab === "orders" && (
        <>
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Order #, product, or address..."
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
              />
            </div>
            <Dropdown
              value={statusFilter}
              onChange={setStatusFilter}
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

          {filteredOrders.length === 0 ? (
            <Card className="p-10 text-center text-sm text-slate-500">No matching orders found.</Card>
          ) : (
            <div className="space-y-5">
              {filteredOrders.map((order) => (
                <Card key={order.id} className="p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-base font-extrabold text-slate-900">Order #{order.id}</span>
                        <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#5B21B6]">
                          {order.status}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-700">
                          {order.payment_status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Ship to: {order.shipping_address} • Placed {new Date(order.created_at).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setComplaintOrder(order);
                          setCompSubject("");
                          setCompDesc("");
                          setCompErrors({});
                        }}
                      >
                        Submit Complaint
                      </Button>
                      <span className="text-lg font-extrabold text-slate-900">
                        {formatPrice(order.total_amount, order.currency)}
                      </span>
                    </div>
                  </div>

                  <OrderProgressTracker status={order.status} />

                  <div className="rounded-xl bg-slate-50 p-3.5 space-y-2.5">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.image_url && (
                            <img
                              src={item.image_url}
                              alt={item.product_title}
                              className="h-10 w-10 rounded-lg object-cover"
                            />
                          )}
                          <Link
                            href={`/products/${item.product_id}`}
                            className="truncate font-medium text-slate-800 hover:text-[#5B21B6]"
                          >
                            {item.quantity}× {item.product_title}
                          </Link>
                        </div>
                        <span className="shrink-0 font-semibold text-slate-900">
                          {formatPrice(item.unit_price * item.quantity, order.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === "complaints" && (
        <>
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={compSearch}
                onChange={(e) => setCompSearch(e.target.value)}
                placeholder="Search by Order # or complaint..."
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
              />
            </div>
            <Dropdown
              value={compStatusFilter}
              onChange={setCompStatusFilter}
              options={[
                { label: "All Statuses", value: "all" },
                { label: "Open", value: "open" },
                { label: "Investigating", value: "investigating" },
                { label: "Resolved", value: "resolved" },
                { label: "Rejected", value: "rejected" },
              ]}
            />
          </div>

          {filteredComplaints.length === 0 ? (
            <Card className="p-10 text-center text-sm text-slate-500">
              No complaints found. You can submit a complaint from any order in the My Orders tab.
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredComplaints.map((c) => {
                const compSteps = ["open", "investigating", "resolved"];
                const cIdx = compSteps.indexOf(c.status);
                return (
                  <Card key={c.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-base font-bold text-slate-900">
                          Complaint #{c.id}: {c.subject}
                        </p>
                        <p className="text-xs text-slate-500">
                          Order #{c.order_id} • Seller: {c.seller_name} • Submitted{" "}
                          {new Date(c.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                          c.status === "resolved"
                            ? "bg-emerald-50 text-emerald-700"
                            : c.status === "rejected"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>

                    <p className="text-sm text-slate-700">{c.description}</p>

                    {c.status !== "rejected" && (
                      <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs font-semibold">
                        {compSteps.map((st, idx) => (
                          <div
                            key={st}
                            className={`rounded-full py-1.5 capitalize ${
                              idx <= cIdx ? "bg-[#5B21B6] text-white" : "bg-slate-100 text-slate-400"
                            }`}
                          >
                            {st}
                          </div>
                        ))}
                      </div>
                    )}

                    {c.admin_note && (
                      <div className="rounded-xl bg-violet-50 p-3 text-xs text-slate-800">
                        <span className="font-bold text-[#5B21B6]">Support Resolution: </span>
                        {c.admin_note}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(complaintOrder)}
        onClose={() => setComplaintOrder(null)}
        title={`Submit Complaint — Order #${complaintOrder?.id || ""}`}
      >
        <form noValidate onSubmit={handleSubmitComplaint} className="space-y-4">
          <Input
            label="Subject"
            value={compSubject}
            error={compErrors.subject}
            onChange={(e) => setCompSubject(e.target.value)}
            placeholder="e.g. Damaged item or missing accessory"
          />
          <Textarea
            label="Description"
            rows={4}
            value={compDesc}
            error={compErrors.description}
            onChange={(e) => setCompDesc(e.target.value)}
            placeholder="Describe the issue in detail..."
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setComplaintOrder(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submittingComp}>
              {submittingComp ? "Submitting..." : "Submit Complaint"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
