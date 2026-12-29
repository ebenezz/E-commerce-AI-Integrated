"use client";

import React, { Suspense, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";

const GUEST_ALLOWED_PREFIXES = ["/marketplace", "/products", "/login"];
const BUYER_ALLOWED_PREFIXES = [
  "/marketplace",
  "/products",
  "/cart",
  "/checkout",
  "/orders",
  "/profile",
  "/reviews",
  "/messages",
  "/login",
];

function isPathAllowed(pathname: string, prefixes: string[]) {
  if (pathname === "/") return true;
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function RoleRouteGuardContent({ children }: Readonly<{ children: React.ReactNode }>) {
  const { user, ready } = useApp();
  const pathname = usePathname() || "/";
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;

    if (!user) {
      if (!isPathAllowed(pathname, GUEST_ALLOWED_PREFIXES)) {
        router.replace("/login");
      }
      return;
    }

    if (user.role === "admin") {
      if (!pathname.startsWith("/admin")) {
        router.replace("/admin");
      }
      return;
    }

    if (user.role === "seller") {
      if (!pathname.startsWith("/seller")) {
        router.replace("/seller");
      }
      return;
    }

    // Buyer
    if (!isPathAllowed(pathname, BUYER_ALLOWED_PREFIXES)) {
      router.replace("/");
    }
  }, [ready, user, pathname, router]);

  if (!ready) {
    if (isPathAllowed(pathname, GUEST_ALLOWED_PREFIXES)) {
      return <>{children}</>;
    }
    return <div className="w-full p-8 text-center text-sm text-slate-500">Loading...</div>;
  }

  // Prevent flash of unauthorized route while redirecting
  if (!user && !isPathAllowed(pathname, GUEST_ALLOWED_PREFIXES)) {
    return null;
  }
  if (user?.role === "admin" && !pathname.startsWith("/admin")) {
    return null;
  }
  if (user?.role === "seller" && !pathname.startsWith("/seller")) {
    return null;
  }
  if (user?.role === "buyer" && !isPathAllowed(pathname, BUYER_ALLOWED_PREFIXES)) {
    return null;
  }

  return <>{children}</>;
}

export function RoleRouteGuard({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<div className="w-full p-8 text-center text-sm text-slate-500">Loading...</div>}>
      <RoleRouteGuardContent>{children}</RoleRouteGuardContent>
    </Suspense>
  );
}
