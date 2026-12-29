"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Button, Card, ChevronLeftIcon, Dropdown, SearchIcon } from "@/components/ui";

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

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function MessagesPage() {
  const { user, token, ready } = useApp();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [threadSearch, setThreadSearch] = useState("");
  const [threadRole, setThreadRole] = useState("all");
  const [activeUserId, setActiveUserId] = useState<number | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    return threads.filter((t) => {
      if (threadRole !== "all" && t.other_user_role !== threadRole) return false;
      if (q && !t.other_user_name.toLowerCase().includes(q) && !t.last_message.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [threads, threadSearch, threadRole]);

  const activeThread = threads.find((t) => t.other_user_id === activeUserId);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeUserId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const sent = await apiFetch<ChatMessage>(
        "/api/messages",
        {
          method: "POST",
          body: JSON.stringify({ receiver_id: activeUserId, content: draft.trim() }),
        },
        token
      );
      setMessages((prev) => [...prev, sent]);
      setThreads((prev) =>
        prev.map((t) =>
          t.other_user_id === activeUserId
            ? { ...t, last_message: sent.content, last_at: sent.created_at }
            : t
        )
      );
      setDraft("");
    } finally {
      setSending(false);
    }
  };

  if (!ready || loading) return <div className="w-full p-8 text-slate-500">Loading messages...</div>;

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to view your messages</h1>
        <p className="mt-2 text-sm text-slate-500">Chat directly with buyers and sellers.</p>
        <Link href="/login" className="mt-4 inline-block">
          <Button>Sign In</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-6 sm:px-8 lg:px-12">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Messages</h1>
          <p className="text-xs text-slate-500">Direct buyer &amp; seller conversations</p>
        </div>
        <Link href="/marketplace">
          <Button variant="outline" size="sm">Browse Marketplace</Button>
        </Link>
      </div>

      {threads.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          No conversations yet. Visit any product page to message a seller!
        </Card>
      ) : (
        <div className="grid h-[calc(100vh-220px)] min-h-[460px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-3">
          {/* Threads List (hidden on mobile when chat is open) */}
          <div
            className={`flex flex-col border-r border-slate-200 bg-slate-50/70 ${
              mobileShowChat ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="border-b border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                <span>Conversations ({filteredThreads.length})</span>
                <Dropdown
                  value={threadRole}
                  onChange={setThreadRole}
                  options={[
                    { label: "All", value: "all" },
                    { label: "Sellers", value: "seller" },
                    { label: "Buyers", value: "buyer" },
                  ]}
                />
              </div>
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search conversations..."
                  className="w-full rounded-full border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#5B21B6] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {filteredThreads.map((t) => {
                const active = activeUserId === t.other_user_id;
                const initial = t.other_user_name.charAt(0).toUpperCase();
                return (
                  <button
                    key={t.other_user_id}
                    type="button"
                    onClick={() => {
                      setActiveUserId(t.other_user_id);
                      setMobileShowChat(true);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${
                      active ? "bg-[#5B21B6] text-white shadow-sm" : "bg-white hover:bg-slate-100"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        active ? "bg-white/20 text-white" : "bg-violet-100 text-[#5B21B6]"
                      }`}
                    >
                      {initial}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold">{t.other_user_name}</p>
                        <span className={`shrink-0 text-[10px] ${active ? "text-violet-200" : "text-slate-400"}`}>
                          {formatTime(t.last_at)}
                        </span>
                      </div>
                      <p className={`truncate text-xs ${active ? "text-violet-100" : "text-slate-500"}`}>
                        {t.last_message}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Conversation */}
          <div
            className={`flex flex-col md:col-span-2 ${
              mobileShowChat ? "flex" : "hidden md:flex"
            }`}
          >
            {activeThread && (
              <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
                  aria-label="Back to conversations"
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                </button>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-[#5B21B6]">
                  {activeThread.other_user_name.charAt(0).toUpperCase()}
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">{activeThread.other_user_name}</p>
                  <p className="text-[11px] capitalize text-slate-500">{activeThread.other_user_role}</p>
                </div>
              </div>
            )}

            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-4">
              {messages.map((m) => {
                const mine = m.sender_id === user.id;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                    <div
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                        mine
                          ? "rounded-br-sm bg-[#5B21B6] text-white"
                          : "rounded-bl-sm border border-slate-200 bg-white text-slate-900"
                      }`}
                    >
                      {m.content}
                    </div>
                    <span className="mt-1 px-1 text-[10px] text-slate-400">
                      {formatTime(m.created_at)}
                    </span>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <form noValidate onSubmit={handleSend} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm focus:border-[#5B21B6] focus:bg-white focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={!draft.trim() || sending}>
                {sending ? "Sending..." : "Send"}
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
