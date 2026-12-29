"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { apiFetch, User } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { BellIcon, Button, CartIcon, ChevronDownIcon, Input, Modal, SearchIcon } from "@/components/ui";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0]?.slice(0, 2) || "U").toUpperCase();
}

function NavbarContent() {
  const pathname = usePathname();
  const isPortal = pathname?.startsWith("/admin") || pathname?.startsWith("/seller");
  const {
    user,
    token,
    cart,
    notifications,
    logout,
    updateUser,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [query, setQuery] = useState("");
  const [showNotifs, setShowNotifs] = useState(false);
  const notifsRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Avatar menu state (Portal)
  const [showAvatarMenu, setShowAvatarMenu] = useState(false);
  const [menuCoords, setMenuCoords] = useState({ top: 0, left: 0 });
  const avatarBtnRef = useRef<HTMLButtonElement>(null);
  const avatarMenuRef = useRef<HTMLDivElement>(null);

  // Edit Profile Modal state
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [fullName, setFullName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileMsg, setProfileMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Change Password Modal state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [pwMsg, setPwMsg] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (!showNotifs) return;
    const onPointerOutside = (e: PointerEvent) => {
      if (notifsRef.current && !notifsRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener("pointerdown", onPointerOutside);
    return () => document.removeEventListener("pointerdown", onPointerOutside);
  }, [showNotifs]);

  useEffect(() => {
    if (!showAvatarMenu) return;
    if (avatarBtnRef.current) {
      const rect = avatarBtnRef.current.getBoundingClientRect();
      const menuWidth = 224;
      setMenuCoords({
        top: rect.bottom + 8,
        left: Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)),
      });
    }
    const onPointerOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        avatarBtnRef.current &&
        !avatarBtnRef.current.contains(target) &&
        avatarMenuRef.current &&
        !avatarMenuRef.current.contains(target)
      ) {
        setShowAvatarMenu(false);
      }
    };
    const onScrollOrResize = () => setShowAvatarMenu(false);
    document.addEventListener("pointerdown", onPointerOutside);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerOutside);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [showAvatarMenu]);

  const totalItems = cart.reduce((acc, c) => acc + c.quantity, 0);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/marketplace?q=${encodeURIComponent(trimmed)}` : "/marketplace");
  };

  const openProfileModal = () => {
    if (!user) return;
    setFullName(user.full_name);
    setStoreName(user.store_name || "");
    setProfileErrors({});
    setProfileMsg("");
    setShowAvatarMenu(false);
    setShowProfileModal(true);
  };

  const openPasswordModal = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwErrors({});
    setPwMsg("");
    setShowAvatarMenu(false);
    setShowPasswordModal(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !token) return;
    setProfileMsg("");
    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = "Full name must be at least 2 characters.";
    if (user.role === "seller" && storeName.trim().length < 2) {
      errs.storeName = "Store name must be at least 2 characters.";
    }
    setProfileErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingProfile(true);
    try {
      const updated = await apiFetch<User>(
        "/api/auth/profile",
        {
          method: "PATCH",
          body: JSON.stringify({
            full_name: fullName.trim(),
            store_name: user.role === "seller" ? storeName.trim() : null,
          }),
        },
        token
      );
      updateUser(updated);
      setProfileMsg("Profile updated!");
      setTimeout(() => setShowProfileModal(false), 700);
    } catch (err) {
      setProfileErrors({ fullName: err instanceof Error ? err.message : "Failed to update profile" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPwMsg("");
    const errs: Record<string, string> = {};
    if (!currentPassword) errs.currentPassword = "Enter your current password.";
    if (newPassword.length < 6) errs.newPassword = "New password must be at least 6 characters.";
    if (newPassword !== confirmPassword) errs.confirmPassword = "Passwords do not match.";
    setPwErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingPw(true);
    try {
      await apiFetch(
        "/api/auth/change-password",
        {
          method: "POST",
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
          }),
        },
        token
      );
      setPwMsg("Password changed!");
      refreshNotifications();
      setTimeout(() => setShowPasswordModal(false), 700);
    } catch (err) {
      setPwErrors({ currentPassword: err instanceof Error ? err.message : "Could not change password" });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="flex w-full items-center justify-between gap-4 px-4 py-3.5 sm:px-8 lg:px-12">
        <div className="flex items-center gap-6">
          <Link
            href={user?.role === "admin" ? "/admin" : user?.role === "seller" ? "/seller" : "/"}
            className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#5B21B6] to-[#4F46E5] text-xs font-extrabold text-white shadow-sm">
              AI
            </span>
            <span>ShopAI</span>
          </Link>

          {!isPortal && (
            <div className="hidden items-center gap-5 text-sm font-medium text-slate-600 lg:flex">
              <Link href="/" className="hover:text-[#5B21B6] transition">Home</Link>
              <Link href="/marketplace" className="hover:text-[#5B21B6] transition">Marketplace</Link>
              {user && (
                <>
                  <Link href="/orders" className="hover:text-[#5B21B6] transition">Orders</Link>
                  <Link href="/reviews" className="hover:text-[#5B21B6] transition">My Reviews</Link>
                  <Link href="/messages" className="hover:text-[#5B21B6] transition">Messages</Link>
                </>
              )}
            </div>
          )}
        </div>

        {!isPortal && (
          <form onSubmit={handleSearch} className="hidden flex-1 max-w-md md:flex">
            <div className="relative flex w-full">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Smart AI search (e.g. wireless headphones)..."
                className="w-full rounded-l-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-r-full bg-[#5B21B6] px-5 py-2 text-sm font-semibold text-white hover:bg-[#4C1D95] transition"
              >
                Search
              </button>
            </div>
          </form>
        )}

        <nav className="flex items-center gap-2.5 text-sm font-medium">
          <LanguageSwitcher />
          {!isPortal && user && (
            <Link
              href="/cart"
              className="relative hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-slate-700 hover:border-[#5B21B6]/40 hover:bg-slate-50 transition md:flex"
            >
              <CartIcon className="h-4 w-4 text-slate-600" />
              <span>Cart</span>
              {totalItems > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#5B21B6] px-1.5 text-[11px] font-bold text-white">
                  {totalItems}
                </span>
              )}
            </Link>
          )}

          {user && (
            <div ref={notifsRef} className="relative">
              <button
                type="button"
                onClick={() => setShowNotifs((s) => !s)}
                className="relative flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50 transition"
                aria-label="Notifications"
              >
                <BellIcon className="h-4 w-4 text-slate-600" />
                {unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl">
                  <div className="mb-2.5 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Notifications
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-semibold text-[#5B21B6] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500">No notifications yet.</p>
                  ) : (
                    <ul className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.slice(0, 8).map((n) => (
                        <li
                          key={n.id}
                          className={`rounded-xl p-2.5 text-xs transition ${
                            n.is_read ? "bg-slate-50" : "border border-violet-200 bg-violet-50/70"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-800">{n.title}</p>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n.id)}
                                className="shrink-0 text-[10px] font-bold text-[#5B21B6] hover:underline"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-600">{n.body}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {user ? (
            <button
              ref={avatarBtnRef}
              type="button"
              onClick={() => setShowAvatarMenu((s) => !s)}
              aria-label="User menu"
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white p-1 pr-2.5 hover:border-[#5B21B6]/40 hover:bg-slate-50 transition"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#5B21B6] to-[#4F46E5] text-xs font-bold text-white">
                {getInitials(user.full_name)}
              </span>
              <ChevronDownIcon className={`h-3.5 w-3.5 text-slate-500 transition ${showAvatarMenu ? "rotate-180" : ""}`} />
            </button>
          ) : (
            <Link href="/login">
              <Button size="sm">Sign In</Button>
            </Link>
          )}
        </nav>
      </div>

      {/* Mobile Search Bar */}
      {!isPortal && (
        <form onSubmit={handleSearch} className="border-t border-slate-100 px-4 py-2.5 md:hidden">
          <div className="relative flex w-full">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Smart AI search..."
              className="w-full rounded-l-full border border-slate-200 bg-slate-50 py-1.5 pl-10 pr-3 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-r-full bg-[#5B21B6] px-4 py-1.5 text-xs font-semibold text-white"
            >
              Search
            </button>
          </div>
        </form>
      )}

      {/* Avatar Dropdown Portal */}
      {user &&
        showAvatarMenu &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={avatarMenuRef}
            style={{ position: "fixed", top: menuCoords.top, left: menuCoords.left, width: 224, zIndex: 9999 }}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="border-b border-slate-100 px-4 py-3">
              <p className="truncate text-xs font-bold text-slate-900">{user.full_name}</p>
              <p className="truncate text-[11px] text-slate-500">{user.email}</p>
              <span className="mt-1 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase text-[#5B21B6]">
                {user.role}
              </span>
            </div>

            <div className="py-1">
              <button
                type="button"
                onClick={openProfileModal}
                className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-violet-50 hover:text-[#5B21B6] transition"
              >
                Edit Profile
              </button>
              <button
                type="button"
                onClick={openPasswordModal}
                className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-violet-50 hover:text-[#5B21B6] transition"
              >
                Change Password
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  setShowAvatarMenu(false);
                  logout();
                }}
                className="block w-full px-4 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
              >
                Logout
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Edit Profile Modal */}
      <Modal open={showProfileModal} onClose={() => setShowProfileModal(false)} title="Edit Profile" maxWidth="max-w-md">
        <form noValidate onSubmit={handleSaveProfile} className="space-y-4">
          <Input label="Email Address" value={user?.email || ""} disabled className="bg-slate-50 text-slate-500" />
          <Input
            label="Full Name"
            value={fullName}
            error={profileErrors.fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          {user?.role === "seller" && (
            <Input
              label="Store Name"
              value={storeName}
              error={profileErrors.storeName}
              onChange={(e) => setStoreName(e.target.value)}
            />
          )}
          {profileMsg && <p className="text-xs font-semibold text-emerald-700">{profileMsg}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowProfileModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? "Saving..." : "Save Profile"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Change Password Modal */}
      <Modal open={showPasswordModal} onClose={() => setShowPasswordModal(false)} title="Change Password" maxWidth="max-w-md">
        <form noValidate onSubmit={handleChangePassword} className="space-y-4">
          <Input
            label="Current Password"
            type="password"
            value={currentPassword}
            error={pwErrors.currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            label="New Password"
            type="password"
            value={newPassword}
            error={pwErrors.newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 6 characters"
          />
          <Input
            label="Confirm New Password"
            type="password"
            value={confirmPassword}
            error={pwErrors.confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          {pwMsg && <p className="text-xs font-semibold text-emerald-700">{pwMsg}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowPasswordModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingPw}>
              {savingPw ? "Updating..." : "Update Password"}
            </Button>
          </div>
        </form>
      </Modal>
    </header>
  );
}

export function Navbar() {
  return (
    <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-white" />}>
      <NavbarContent />
    </Suspense>
  );
}
