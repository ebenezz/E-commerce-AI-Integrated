"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";

export default function LoginPage() {
  const { login, register } = useApp();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"buyer" | "seller">("buyer");
  const [storeName, setStoreName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user =
        mode === "login"
          ? await login(email, password)
          : await register({
              email,
              full_name: fullName,
              password,
              role,
              store_name: role === "seller" ? storeName : undefined,
            });
      if (user.role === "seller") router.push("/seller");
      else if (user.role === "admin") router.push("/admin");
      else router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPass: string) => {
    setError("");
    setLoading(true);
    try {
      const user = await login(demoEmail, demoPass);
      if (user.role === "seller") router.push("/seller");
      else if (user.role === "admin") router.push("/admin");
      else router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex rounded-lg bg-slate-100 p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 rounded-md py-2 ${mode === "login" ? "bg-white shadow-sm" : "text-slate-600"}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 rounded-md py-2 ${mode === "register" ? "bg-white shadow-sm" : "text-slate-600"}`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Account Type</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as "buyer" | "seller")}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="buyer">Buyer / Customer</option>
                  <option value="seller">Seller / Vendor</option>
                </select>
              </div>
              {role === "seller" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Store Name</label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#5B21B6] py-2.5 text-sm font-semibold text-white hover:bg-[#4C1D95] disabled:opacity-50 transition"
          >
            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            1-Click Demo Accounts
          </p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              onClick={() => quickLogin("buyer1@shopai.com", "buyer123")}
              className="rounded-lg border border-slate-200 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Buyer
            </button>
            <button
              type="button"
              onClick={() => quickLogin("seller1@shopai.com", "seller123")}
              className="rounded-lg border border-slate-200 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Seller
            </button>
            <button
              type="button"
              onClick={() => quickLogin("admin@shopai.com", "admin123")}
              className="rounded-lg border border-slate-200 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
