"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { apiFetch } from "@/lib/api";
import { Button, Dropdown, Input, ShieldIcon, SparklesIcon, TruckIcon } from "@/components/ui";

export default function LoginPage() {
  const { login, register } = useApp();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"buyer" | "seller">("buyer");
  const [storeName, setStoreName] = useState("");

  // Forgot / Reset Password state
  const [resetOtp, setResetOtp] = useState("");
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [newResetPassword, setNewResetPassword] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "forgot") {
      setMode("forgot");
    }
  }, []);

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

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMsg("");
    if (resetStep === "request") {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setFieldErrors({ email: "Please enter a valid email address." });
        return;
      }
      setFieldErrors({});
      setLoading(true);
      try {
        const res = await apiFetch<{ ok: boolean; message: string; demo_otp?: string }>(
          "/api/auth/forgot-password",
          { method: "POST", body: JSON.stringify({ email: email.trim() }) }
        );
        if (res.demo_otp) setResetOtp(res.demo_otp);
        setInfoMsg(res.message);
        setResetStep("confirm");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not request verification code");
      } finally {
        setLoading(false);
      }
      return;
    }

    const errs: Record<string, string> = {};
    if (!/^\d{6}$/.test(resetOtp.trim())) errs.resetOtp = "Enter the 6-digit verification code.";
    if (newResetPassword.length < 6) errs.newResetPassword = "Password must be at least 6 characters.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          otp: resetOtp.trim(),
          new_password: newResetPassword,
        }),
      });
      setMode("login");
      setResetStep("request");
      setResetOtp("");
      setNewResetPassword("");
      setInfoMsg("Password reset successfully! Please sign in with your new password.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired verification code");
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
    <div className="w-full px-4 py-6 sm:px-8 lg:px-12 lg:py-10">
      <div className="grid min-h-[calc(100vh-160px)] w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg lg:grid-cols-2">
        {/* Left Brand Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-[#0B0F19] via-[#1E1B4B] to-[#5B21B6] p-8 text-white sm:p-12">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 text-xl font-bold">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-xs font-extrabold text-white backdrop-blur">
                AI
              </span>
              <span>ShopAI</span>
            </Link>

            <h1 className="mt-8 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Better. Faster. Smarter Shopping.
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
              Sign in to access personalized ML product recommendations, real-time buyer–seller chat, and instant Stripe checkout.
            </p>
          </div>

          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 backdrop-blur">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6] text-white">
                <SparklesIcon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold">AI-Powered Discovery</p>
                <p className="text-[11px] text-slate-300">Semantic search, personalized picks, and 24/7 AI assistant.</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 backdrop-blur">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6] text-white">
                <ShieldIcon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold">Secure Stripe Checkout</p>
                <p className="text-[11px] text-slate-300">Protected payments and role-based seller &amp; admin portals.</p>
              </div>
            </div>

            <div className="hidden items-start gap-3 rounded-2xl bg-white/10 p-3.5 backdrop-blur sm:flex">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B21B6] text-white">
                <TruckIcon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold">Live Order Tracking</p>
                <p className="text-[11px] text-slate-300">Follow every order from confirmation to delivery.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Form Panel */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:p-14">
          <div className="mx-auto w-full max-w-md space-y-6">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">
                {mode === "login"
                  ? "Welcome back"
                  : mode === "register"
                  ? "Create your account"
                  : "Reset your password"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {mode === "login"
                  ? "Enter your credentials or use a 1-click demo account below."
                  : mode === "register"
                  ? "Join ShopAI as a buyer or launch your store as a seller."
                  : "Request a 6-digit verification code and set a new password."}
              </p>
            </div>

            {mode !== "forgot" && (
              <div className="flex rounded-full bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setFieldErrors({});
                    setError("");
                    setInfoMsg("");
                  }}
                  className={`flex-1 rounded-full py-2.5 transition ${
                    mode === "login" ? "bg-white text-[#5B21B6] shadow-sm" : "text-slate-600"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setFieldErrors({});
                    setError("");
                    setInfoMsg("");
                  }}
                  className={`flex-1 rounded-full py-2.5 transition ${
                    mode === "register" ? "bg-white text-[#5B21B6] shadow-sm" : "text-slate-600"
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                {infoMsg}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            {mode === "forgot" ? (
              <form noValidate onSubmit={handleForgotSubmit} className="space-y-4">
                {resetStep === "request" ? (
                  <Input
                    label="Account Email"
                    type="email"
                    value={email}
                    error={fieldErrors.email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                ) : (
                  <>
                    <Input
                      label="6-Digit Verification Code"
                      inputMode="numeric"
                      maxLength={6}
                      value={resetOtp}
                      error={fieldErrors.resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="123456"
                    />
                    <Input
                      label="New Password"
                      type="password"
                      value={newResetPassword}
                      error={fieldErrors.newResetPassword}
                      onChange={(e) => setNewResetPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                    />
                  </>
                )}

                <Button type="submit" fullWidth size="lg" disabled={loading}>
                  {loading
                    ? "Please wait..."
                    : resetStep === "request"
                    ? "Send 6-Digit Code →"
                    : "Reset Password →"}
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setResetStep("request");
                    setFieldErrors({});
                    setError("");
                  }}
                  className="w-full text-center text-xs font-semibold text-[#5B21B6] hover:underline"
                >
                  ← Back to Sign In
                </button>
              </form>
            ) : (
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
                  label="Email Address"
                  type="email"
                  value={email}
                  error={fieldErrors.email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />

                <div className="relative">
                  <Input
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    error={fieldErrors.password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="pr-16"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-[30px] text-[11px] font-semibold text-[#5B21B6] hover:underline"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>

                {mode === "login" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setResetStep("request");
                        setFieldErrors({});
                        setError("");
                        setInfoMsg("");
                      }}
                      className="text-xs font-semibold text-[#5B21B6] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <Button type="submit" fullWidth size="lg" disabled={loading}>
                  {loading ? "Please wait..." : mode === "login" ? "Sign In →" : "Create Account →"}
                </Button>
              </form>
            )}

            <div className="border-t border-slate-200 pt-5">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                1-Click Demo Access
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin("buyer1@shopai.com", "buyer123")}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left hover:border-[#5B21B6]/50 hover:bg-violet-50/40 transition"
                >
                  <p className="text-xs font-bold text-slate-900">Buyer</p>
                  <p className="text-[10px] text-slate-500">Shop &amp; Track</p>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin("seller1@shopai.com", "seller123")}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left hover:border-[#5B21B6]/50 hover:bg-violet-50/40 transition"
                >
                  <p className="text-xs font-bold text-slate-900">Seller</p>
                  <p className="text-[10px] text-slate-500">AI Listing Hub</p>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin("admin@shopai.com", "admin123")}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left hover:border-[#5B21B6]/50 hover:bg-violet-50/40 transition"
                >
                  <p className="text-xs font-bold text-slate-900">Admin</p>
                  <p className="text-[10px] text-slate-500">Control Panel</p>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
