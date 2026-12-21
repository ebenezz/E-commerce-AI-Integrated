"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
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
  addToCart: (product: Product, qty?: number) => void;
  updateCartQty: (productId: number, qty: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  refreshNotifications: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const savedToken = localStorage.getItem("shopai_token");
    const savedCart = localStorage.getItem("shopai_cart");
    if (savedCart) {
      try {
        setCart(JSON.parse(savedCart));
      } catch {
        // ignore invalid cart
      }
    }
    if (savedToken) {
      setToken(savedToken);
      apiFetch<User>("/api/auth/me", {}, savedToken)
        .then((u) => {
          setUser(u);
          return apiFetch<NotificationItem[]>("/api/notifications", {}, savedToken);
        })
        .then((notifs) => setNotifications(notifs))
        .catch(() => {
          localStorage.removeItem("shopai_token");
          setToken(null);
          setUser(null);
        })
        .finally(() => setReady(true));
    } else {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (ready) {
      localStorage.setItem("shopai_cart", JSON.stringify(cart));
    }
  }, [cart, ready]);

  const refreshNotifications = async () => {
    if (!token) return;
    try {
      const data = await apiFetch<NotificationItem[]>("/api/notifications", {}, token);
      setNotifications(data);
    } catch {
      // ignore
    }
  };

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem("shopai_token", res.access_token);
    setToken(res.access_token);
    setUser(res.user);
    const notifs = await apiFetch<NotificationItem[]>("/api/notifications", {}, res.access_token).catch(() => []);
    setNotifications(notifs);
    return res.user;
  };

  const register = async (payload: {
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
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem("shopai_token");
    setToken(null);
    setUser(null);
    setNotifications([]);
  };

  const addToCart = (product: Product, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: Math.min(product.stock, c.quantity + qty) } : c
        );
      }
      return [...prev, { product, quantity: qty }];
    });
  };

  const updateCartQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) => prev.map((c) => (c.product.id === productId ? { ...c, quantity: qty } : c)));
  };

  const removeFromCart = (productId: number) => {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  };

  const clearCart = () => setCart([]);

  return (
    <AppContext.Provider
      value={{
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
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
