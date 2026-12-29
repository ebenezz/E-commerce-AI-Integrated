"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/context/AppContext";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  productIds?: number[];
}

function AiAssistantWidgetContent() {
  const pathname = usePathname();
  const { token } = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! I'm ShopAI Assistant. Ask me to find products, compare options, or check your orders.",
    },
  ]);
  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerOutside = (e: PointerEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerOutside);
    return () => document.removeEventListener("pointerdown", onPointerOutside);
  }, [open]);

  if (pathname?.startsWith("/admin") || pathname?.startsWith("/seller")) {
    return null;
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = input.trim();
    if (!msg || loading) return;
    setTurns((prev) => [...prev, { id: `${Date.now()}-u`, role: "user", text: msg }]);
    setInput("");
    setLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await apiFetch<{ reply: string; recommended_product_ids: number[] }>(
        "/api/ai/chat",
        {
          method: "POST",
          body: JSON.stringify({ message: msg }),
          signal: controller.signal,
        },
        token
      );
      setTurns((prev) => [
        ...prev,
        { id: `${Date.now()}-a`, role: "assistant", text: res.reply, productIds: res.recommended_product_ids },
      ]);
    } catch {
      setTurns((prev) => [
        ...prev,
        { id: `${Date.now()}-e`, role: "assistant", text: "Sorry, I couldn't reach the AI service right now." },
      ]);
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  };

  return (
    <div ref={widgetRef} className="fixed bottom-20 right-4 z-50 md:bottom-5 md:right-5">
      {open && (
        <div className="mb-3 flex h-96 w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#0B0F19] via-[#1E1B4B] to-[#5B21B6] px-4 py-3 text-white">
            <span className="text-sm font-bold">ShopAI Assistant</span>
            <button type="button" onClick={() => setOpen(false)} className="text-xs font-semibold opacity-90 hover:opacity-100">
              Close
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            {turns.map((t) => (
              <div key={t.id} className={`flex flex-col ${t.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 ${
                    t.role === "user" ? "bg-[#5B21B6] text-white" : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {t.text}
                </div>
                {t.productIds && t.productIds.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {t.productIds.map((pid) => (
                      <Link
                        key={pid}
                        href={`/products/${pid}`}
                        onClick={() => setOpen(false)}
                        className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#5B21B6] hover:bg-violet-100"
                      >
                        View Item #{pid}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && <p className="text-slate-400">Thinking...</p>}
          </div>

          <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-200 p-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask ShopAI..."
              className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-[#5B21B6] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#4C1D95]"
            >
              Send
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#5B21B6] to-[#4F46E5] px-5 py-3 text-sm font-semibold text-white shadow-lg hover:opacity-95 transition"
      >
        <span>AI Assistant</span>
      </button>
    </div>
  );
}

export function AiAssistantWidget() {
  return (
    <Suspense fallback={null}>
      <AiAssistantWidgetContent />
    </Suspense>
  );
}
