"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, NotificationItem, Product, User } from "@/lib/api";

export interface CartEntry {
  product: Product;
  quantity: number;
}

interface AppContextValue {
  user: User | null;
  token: string | null;
  cart: CartEntry[];
  notifications: NotificationItem[];
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    role: "buyer" | "seller";
    store_name?: string;
  }) => Promise<User>;
  logout: () => void;
  addToCart: (product: Product, qty?: number) => boolean;
  updateCartQty: (productId: number, qty: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateUser: (updated: User) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function loadUserCart(userId: number): CartEntry[] {
  try {
    const raw = localStorage.getItem(`shopai_cart_${userId}`);
    return raw ? (JSON.parse(raw) as CartEntry[]) : [];
  } catch {
    return [];
  }
}

export function AppProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    localStorage.removeItem("shopai_cart");
    const savedToken = localStorage.getItem("shopai_token");
    if (savedToken) {
      setToken(savedToken);
      apiFetch<User>("/api/auth/me", {}, savedToken)
        .then((u) => {
          setUser(u);
          setCart(loadUserCart(u.id));
          return apiFetch<NotificationItem[]>("/api/notifications", {}, savedToken);
        })
        .then((notifs) => setNotifications(notifs))
        .catch(() => {
          localStorage.removeItem("shopai_token");
          setToken(null);
          setUser(null);
          setCart([]);
        })
        .finally(() => setReady(true));
    } else {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (ready && user) {
      localStorage.setItem(`shopai_cart_${user.id}`, JSON.stringify(cart));
    }
  }, [cart, ready, user]);

  const refreshNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiFetch<NotificationItem[]>("/api/notifications", {}, token);
      setNotifications(data);
    } catch {
      // ignore
    }
  }, [token]);

  const markNotificationRead = useCallback(async (id: number) => {
    if (!token) return;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    await apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" }, token).catch(() => {});
  }, [token]);

  const markAllNotificationsRead = useCallback(async () => {
    if (!token) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await apiFetch("/api/notifications/read-all", { method: "PATCH" }, token).catch(() => {});
  }, [token]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem("shopai_token", res.access_token);
    setToken(res.access_token);
    setUser(res.user);
    setCart(loadUserCart(res.user.id));
    const notifs = await apiFetch<NotificationItem[]>("/api/notifications", {}, res.access_token).catch(() => []);
    setNotifications(notifs);
    return res.user;
  }, []);

  const register = useCallback(async (payload: {
    email: string;
    full_name: string;
    password: string;
    role: "buyer" | "seller";
    store_name?: string;
  }) => {
    const res = await apiFetch<{ access_token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    localStorage.setItem("shopai_token", res.access_token);
    setToken(res.access_token);
    setUser(res.user);
    setCart([]);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("shopai_token");
    setToken(null);
    setUser(null);
    setCart([]);
    setNotifications([]);
  }, []);

  const addToCart = useCallback((product: Product, qty = 1): boolean => {
    if (!user || !token) {
      router.push("/login");
      return false;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: Math.min(product.stock, c.quantity + qty) } : c
        );
      }
      return [...prev, { product, quantity: qty }];
    });
    return true;
  }, [user, token, router]);

  const updateCartQty = useCallback((productId: number, qty: number) => {
    if (!user) return;
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) => prev.map((c) => (c.product.id === productId ? { ...c, quantity: qty } : c)));
  }, [user]);

  const removeFromCart = useCallback((productId: number) => {
    if (!user) return;
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  }, [user]);

  const clearCart = useCallback(() => setCart([]), []);

  const updateUser = useCallback((updated: User) => {
    setUser(updated);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      token,
      cart,
      notifications,
      ready,
      login,
      register,
      logout,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      updateUser,
    }),
    [
      user,
      token,
      cart,
      notifications,
      ready,
      login,
      register,
      logout,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      updateUser,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
