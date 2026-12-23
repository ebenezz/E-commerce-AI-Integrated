"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/context/AppContext";

interface Thread {
  other_user_id: number;
  other_user_name: string;
  other_user_role: string;
  last_message: string;
  last_at: string;
}

interface ChatMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  product_id?: number | null;
  content: string;
  created_at: string;
}

export default function MessagesPage() {
  const { user, token, ready } = useApp();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeUserId, setActiveUserId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    if (!token) {
      setLoading(false);
      return;
    }
    apiFetch<Thread[]>("/api/messages/threads", {}, token)
      .then((data) => {
        setThreads(data);
        if (data.length > 0) setActiveUserId(data[0].other_user_id);
      })
      .finally(() => setLoading(false));
  }, [ready, token]);

  useEffect(() => {
    if (!token || !activeUserId) return;
    apiFetch<ChatMessage[]>(`/api/messages/${activeUserId}`, {}, token).then(setMessages);
  }, [token, activeUserId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeUserId || !draft.trim()) return;
    const sent = await apiFetch<ChatMessage>(
      "/api/messages",
      {
        method: "POST",
        body: JSON.stringify({ receiver_id: activeUserId, content: draft.trim() }),
      },
      token
    );
    setMessages((prev) => [...prev, sent]);
    setDraft("");
  };

  if (!ready || loading) return <div className="mx-auto max-w-5xl p-8 text-slate-500">Loading messages...</div>;

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to view your messages</h1>
        <Link href="/login" className="mt-4 inline-block rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-8 sm:px-8 lg:px-12">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Buyer–Seller Messages</h1>

      {threads.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          No conversations yet. Visit any product page to message a seller!
        </div>
      ) : (
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white md:grid-cols-3 min-h-[480px]">
          <div className="border-r border-slate-200 bg-slate-50 p-3 space-y-2">
            {threads.map((t) => (
              <button
                key={t.other_user_id}
                type="button"
                onClick={() => setActiveUserId(t.other_user_id)}
                className={`w-full rounded-xl p-3 text-left transition ${
                  activeUserId === t.other_user_id ? "bg-indigo-600 text-white" : "bg-white hover:bg-slate-100"
                }`}
              >
                <p className="text-sm font-semibold">{t.other_user_name}</p>
                <p className={`truncate text-xs ${activeUserId === t.other_user_id ? "text-indigo-100" : "text-slate-500"}`}>
                  {t.last_message}
                </p>
              </button>
            ))}
          </div>

          <div className="flex flex-col md:col-span-2">
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {messages.map((m) => {
                const mine = m.sender_id === user.id;
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${
                        mine ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-900"
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-200 p-3">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
