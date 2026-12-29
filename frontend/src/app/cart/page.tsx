"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Button, Card, Input } from "@/components/ui";

export default function CartPage() {
  const { user, cart, token, ready, updateCartQty, removeFromCart } = useApp();
  const router = useRouter();
  const [address, setAddress] = useState("");
  const [addressError, setAddressError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"stripe" | "chapa">("chapa");
  const [chapaWallet, setChapaWallet] = useState<"Telebirr" | "CBE Birr" | "M-Pesa" | "Card / Bank">("Telebirr");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  if (!ready) {
    return <div className="w-full p-8 text-slate-500">Loading cart...</div>;
  }

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to use your cart</h1>
        <p className="mt-2 text-sm text-slate-500">Create an account or sign in to add items and checkout.</p>
        <Link href="/login" className="mt-6 inline-block">
          <Button>Sign In</Button>
        </Link>
      </div>
    );
  }

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      router.push("/login");
      return;
    }
    if (address.trim().length < 5) {
      setAddressError("Please enter a valid shipping address (at least 5 characters).");
      return;
    }
    setAddressError("");

    if (paymentMethod === "chapa") {
      const cleanedPhone = phoneNumber.replace(/\s+/g, "");
      if (!/^(09|07)\d{8}$/.test(cleanedPhone) && !/^\+251(9|7)\d{8}$/.test(cleanedPhone)) {
        setPhoneError("Enter a valid Ethiopian phone number (e.g. 0911223344 or 0711223344).");
        return;
      }
      setPhoneError("");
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
            shipping_address: address.trim(),
            payment_method: paymentMethod,
            ...(paymentMethod === "chapa"
              ? {
                  chapa_wallet: chapaWallet,
                  phone_number: phoneNumber.replace(/\s+/g, ""),
                }
              : {}),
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
        <Link href="/" className="mt-6 inline-block">
          <Button>Browse Marketplace</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 sm:px-8 lg:px-12">
      <h1 className="mb-6 text-2xl font-extrabold text-slate-900">Your Cart ({cart.length})</h1>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        <div className="md:col-span-2 space-y-4">
          {cart.map(({ product, quantity }) => (
            <Card key={product.id} className="flex items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-4">
                {product.image_url && (
                  <img
                    src={product.image_url}
                    alt={product.title}
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                )}
                <div>
                  <Link href={`/products/${product.id}`} className="font-semibold text-slate-900 hover:text-[#5B21B6]">
                    {product.title}
                  </Link>
                  <p className="text-xs text-slate-500">${product.price.toFixed(2)} each</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Custom Stepper (replaces native number input spinner) */}
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, quantity - 1)}
                    className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-[#5B21B6]"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span className="min-w-6 text-center text-xs font-bold text-slate-900">{quantity}</span>
                  <button
                    type="button"
                    disabled={quantity >= product.stock}
                    onClick={() => updateCartQty(product.id, quantity + 1)}
                    className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-[#5B21B6] disabled:opacity-40"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeFromCart(product.id)}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            </Card>
          ))}
        </div>

        <form noValidate onSubmit={handleCheckout} className="h-fit rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Order Summary</h2>
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">Subtotal</span>
            <span className="font-bold text-slate-900">${subtotal.toFixed(2)}</span>
          </div>

          <Input
            label="Shipping Address"
            type="text"
            value={address}
            error={addressError}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, City, Country"
          />

          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Payment Method
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod("chapa")}
                className={`rounded-xl border p-3 text-left transition ${
                  paymentMethod === "chapa"
                    ? "border-[#5B21B6] bg-violet-50/70 ring-1 ring-[#5B21B6]"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <p className="text-sm font-bold text-slate-900">Chapa</p>
                <p className="text-[11px] text-slate-500">Telebirr, CBE Birr, Cards</p>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("stripe")}
                className={`rounded-xl border p-3 text-left transition ${
                  paymentMethod === "stripe"
                    ? "border-[#5B21B6] bg-violet-50/70 ring-1 ring-[#5B21B6]"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <p className="text-sm font-bold text-slate-900">Stripe</p>
                <p className="text-[11px] text-slate-500">International Cards</p>
              </button>
            </div>
          </div>

          {paymentMethod === "chapa" && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Select Wallet
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(["Telebirr", "CBE Birr", "M-Pesa", "Card / Bank"] as const).map((wallet) => (
                    <button
                      key={wallet}
                      type="button"
                      onClick={() => setChapaWallet(wallet)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                        chapaWallet === wallet
                          ? "border-[#5B21B6] bg-[#5B21B6] text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {wallet}
                    </button>
                  ))}
                </div>
              </div>

              <Input
                label="Paying Phone Number"
                type="tel"
                value={phoneNumber}
                error={phoneError}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="0911223344"
              />
            </div>
          )}

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <Button type="submit" fullWidth size="lg" disabled={loading}>
            {loading
              ? `Redirecting to ${paymentMethod === "chapa" ? "Chapa" : "Stripe"}...`
              : `Proceed to ${paymentMethod === "chapa" ? "Chapa" : "Stripe"} Checkout →`}
          </Button>
        </form>
      </div>
    </div>
  );
}
