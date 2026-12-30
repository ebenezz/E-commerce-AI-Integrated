export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export type UserRole = "buyer" | "seller" | "admin";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  store_name?: string | null;
  is_active: boolean;
  created_at: string;
  orders_count?: number;
  products_count?: number;
}

export interface Product {
  id: number;
  seller_id: number;
  title: string;
  description: string;
  category: string;
  condition: "new" | "like_new" | "good" | "fair";
  brand_tier: "budget" | "standard" | "premium";
  price: number;
  currency: "USD" | "ETB";
  stock: number;
  image_url?: string | null;
  tags: string;
  is_active: boolean;
  created_at: string;
  avg_rating?: number | null;
  review_count: number;
  seller_name?: string | null;
  orders_count?: number;
  units_sold?: number;
  revenue?: number;
}

export interface Recommendation {
  product: Product;
  score: number;
  reason: string;
}

export interface OrderItem {
  id: number;
  product_id: number;
  product_title: string;
  image_url?: string | null;
  quantity: number;
  unit_price: number;
}

export interface Order {
  id: number;
  buyer_id: number;
  buyer_name?: string | null;
  buyer_email?: string | null;
  status: "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";
  total_amount: number;
  currency?: "USD" | "ETB";
  shipping_address: string;
  payment_status: string;
  stripe_session_id?: string | null;
  created_at: string;
  items: OrderItem[];
}

export interface Review {
  id: number;
  product_id: number;
  buyer_id: number;
  buyer_name: string;
  rating: number;
  comment: string;
  created_at: string;
  product_title?: string | null;
  product_image?: string | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface Complaint {
  id: number;
  order_id: number;
  buyer_id: number;
  buyer_name: string;
  buyer_email: string;
  seller_id?: number | null;
  seller_name: string;
  order_total: number;
  subject: string;
  description: string;
  status: "open" | "investigating" | "resolved" | "rejected";
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export function formatPrice(amount: number, currency: string = "USD"): string {
  const cur = (currency || "USD").toUpperCase();
  if (cur === "ETB") {
    return `ETB ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  return res.json() as Promise<T>;
}
