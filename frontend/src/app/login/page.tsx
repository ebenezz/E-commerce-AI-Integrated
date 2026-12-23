"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { Button, Dropdown, Input } from "@/components/ui";

export default function LoginPage() {
  const { login, register } = useApp();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"buyer" | "seller">("buyer");
  const [storeName, setStoreName] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "Please enter a valid email address.";
    }
    if (!password || password.length < 6) {
      errs.password = "Password must be at least 6 characters.";
    }
    if (mode === "register") {
      if (fullName.trim().length < 2) errs.fullName = "Full name is required.";
      if (role === "seller" && storeName.trim().length < 2) {
        errs.storeName = "Store name is required for sellers.";
      }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;

    setLoading(true);
    try {
      const user =
        mode === "login"
          ? await login(email.trim(), password)
          : await register({
              email: email.trim(),
              full_name: fullName.trim(),
              password,
              role,
              store_name: role === "seller" ? storeName.trim() : undefined,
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
    setFieldErrors({});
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
        <div className="mb-6 flex rounded-full bg-slate-100 p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setFieldErrors({});
              setError("");
            }}
            className={`flex-1 rounded-full py-2 transition ${mode === "login" ? "bg-white shadow-sm text-[#5B21B6]" : "text-slate-600"}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setFieldErrors({});
              setError("");
            }}
            className={`flex-1 rounded-full py-2 transition ${mode === "register" ? "bg-white shadow-sm text-[#5B21B6]" : "text-slate-600"}`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <>
              <Input
                label="Full Name"
                type="text"
                value={fullName}
                error={fieldErrors.fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Abebe Kebede"
              />
              <Dropdown
                label="Account Type"
                fullWidth
                value={role}
                onChange={(val) => setRole(val as "buyer" | "seller")}
                options={[
                  { label: "Buyer / Customer", value: "buyer" },
                  { label: "Seller / Vendor", value: "seller" },
                ]}
              />
              {role === "seller" && (
                <Input
                  label="Store Name"
                  type="text"
                  value={storeName}
                  error={fieldErrors.storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="My Tech Store"
                />
              )}
            </>
          )}

          <Input
            label="Email"
            type="email"
            value={email}
            error={fieldErrors.email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />

          <Input
            label="Password"
            type="password"
            value={password}
            error={fieldErrors.password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
          />

          <Button type="submit" fullWidth disabled={loading}>
            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
          </Button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            1-Click Demo Accounts
          </p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <Button type="button" variant="outline" size="sm" onClick={() => quickLogin("buyer1@shopai.com", "buyer123")}>
              Buyer
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => quickLogin("seller1@shopai.com", "seller123")}>
              Seller
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => quickLogin("admin@shopai.com", "admin123")}>
              Admin
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
