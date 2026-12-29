"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, User } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Button, Card, CardHeader, Input } from "@/components/ui";

export function ProfilePanel() {
  const { user, token, updateUser, refreshNotifications } = useApp();

  const [fullName, setFullName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileMsg, setProfileMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [pwMsg, setPwMsg] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setStoreName(user.store_name || "");
    }
  }, [user]);

  if (!user || !token) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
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
      setProfileMsg("Profile updated successfully.");
    } catch (err) {
      setProfileErrors({ fullName: err instanceof Error ? err.message : "Failed to update profile" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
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
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg("Password changed successfully.");
      refreshNotifications();
    } catch (err) {
      setPwErrors({ currentPassword: err instanceof Error ? err.message : "Could not change password" });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Profile Details" subtitle={`Signed in as ${user.role}`} />
        <form noValidate onSubmit={handleSaveProfile} className="p-6 space-y-4">
          <Input label="Email Address" value={user.email} disabled className="bg-slate-50 text-slate-500" />
          <Input
            label="Full Name"
            value={fullName}
            error={profileErrors.fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          {user.role === "seller" && (
            <Input
              label="Store Name"
              value={storeName}
              error={profileErrors.storeName}
              onChange={(e) => setStoreName(e.target.value)}
            />
          )}
          {profileMsg && <p className="text-xs font-semibold text-emerald-700">{profileMsg}</p>}
          <Button type="submit" disabled={savingProfile}>
            {savingProfile ? "Saving..." : "Save Profile"}
          </Button>
        </form>
      </Card>

      <Card>
        <CardHeader title="Change Password" subtitle="Keep your account secure" />
        <form noValidate onSubmit={handleChangePassword} className="p-6 space-y-4">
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
          <Button type="submit" disabled={savingPw}>
            {savingPw ? "Updating..." : "Update Password"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
