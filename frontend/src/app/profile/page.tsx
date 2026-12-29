"use client";

import React from "react";
import { ProfilePanel } from "@/components/ProfilePanel";

export default function BuyerProfilePage() {
  return (
    <div className="w-full px-4 py-8 space-y-6 sm:px-8 lg:px-12">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Account &amp; Profile</h1>
        <p className="text-xs text-slate-500">Manage your personal information and password</p>
      </div>
      <ProfilePanel />
    </div>
  );
}
