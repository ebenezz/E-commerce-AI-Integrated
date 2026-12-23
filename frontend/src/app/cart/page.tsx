"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/context/AppContext";

export default function CartPage() {
  const { cart, token, updateCartQty, removeFromCart } = useApp();
  const router = useRouter();
  const [address, setAddress] = useState("Bole Sub-City, Addis Ababa");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      router.push("/login");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ checkout_url: string; order_id: number; mode: string }>(
        "/api/orders/checkout",
        {
          method: "POST",
          body: JSON.stringify({
            items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
            shipping_address: address,
          }),
        },
        token
      );
      window.location.href = res.checkout_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setLoading(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Your cart is empty</h1>
        <p className="mt-2 text-sm text-slate-500">Explore our AI-curated marketplace to add items.</p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-[#5B21B6] px-6 py-3 text-sm font-semibold text-white hover:bg-[#4C1D95]"
        >
          Browse Marketplace
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 sm:px-8 lg:px-12">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Shopping Cart</h1>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        <div className="md:col-span-2 space-y-4">
          {cart.map(({ product, quantity }) => (
            <div
              key={product.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center gap-4">
                {product.image_url && (
                  <img
                    src={product.image_url}
                    alt={product.title}
                    className="h-16 w-16 rounded-lg object-cover"
                  />
                )}
                <div>
                  <Link href={`/products/${product.id}`} className="font-semibold text-slate-900 hover:text-indigo-600">
                    {product.title}
                  </Link>
                  <p className="text-xs text-slate-500">${product.price.toFixed(2)} each</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={product.stock}
                  value={quantity}
                  onChange={(e) => updateCartQty(product.id, Number(e.target.value))}
                  className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center text-sm"
                />
                <button
                  type="button"
                  onClick={() => removeFromCart(product.id)}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleCheckout} className="h-fit rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Order Summary</h2>
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">Subtotal</span>
            <span className="font-bold text-slate-900">${subtotal.toFixed(2)}</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Shipping Address</label>
            <input
              type="text"
              required
              minLength={5}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#5B21B6] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4C1D95] disabled:opacity-50 transition"
          >
            {loading ? "Redirecting to Stripe..." : "Proceed to Stripe Checkout →"}
          </button>
        </form>
      </div>
    </div>
  );
}
