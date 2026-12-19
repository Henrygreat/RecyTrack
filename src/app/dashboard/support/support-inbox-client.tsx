"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  User,
} from "lucide-react";
import type { SupportMessage, SupportThread } from "@/lib/support-chat";

interface SupportInboxClientProps {
  initialThreads: SupportThread[];
  initialThreadId: string | null;
  initialMessages: SupportMessage[];
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) {
    return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SupportInboxClient({
  initialThreads,
  initialThreadId,
  initialMessages,
}: SupportInboxClientProps) {
  const [threads, setThreads] = useState<SupportThread[]>(initialThreads);
  const [selectedId, setSelectedId] = useState<string | null>(initialThreadId);
  const [messages, setMessages] = useState<SupportMessage[]>(initialMessages);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "RESOLVED">("OPEN");
  const [search, setSearch] = useState("");
  const [replyText, setReplyText] = useState("");
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === selectedId) ?? null,
    [threads, selectedId]
  );

  // If initial selected thread is RESOLVED, default filter to ALL so it's visible
  useEffect(() => {
    if (initialThreadId) {
      const initial = initialThreads.find((t) => t.id === initialThreadId);
      if (initial?.status === "RESOLVED") {
        setStatusFilter("ALL");
      }
    }
  }, [initialThreadId, initialThreads]);

  const fetchInbox = useCallback(
    async (threadIdToLoad?: string | null, silent = true) => {
      if (!silent) setLoadingThread(true);
      try {
        const params = new URLSearchParams({ status: "ALL" });
        if (threadIdToLoad) params.set("threadId", threadIdToLoad);
        const res = await fetch(`/api/dashboard/support/threads?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!silent) setError("Could not load support conversations.");
          return;
        }
        const data = (await res.json()) as {
          threads?: SupportThread[];
          messages?: SupportMessage[];
        };
        setThreads(data.threads ?? []);
        if (threadIdToLoad) {
          setMessages(data.messages ?? []);
        }
      } catch {
        if (!silent) setError("Connection error refreshing support inbox.");
      } finally {
        if (!silent) setLoadingThread(false);
      }
    },
    []
  );

  // Live 4-second polling for new customer messages
  useEffect(() => {
    const interval = window.setInterval(() => {
      void fetchInbox(selectedId, true);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [selectedId, fetchInbox]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  const handleSelectThread = async (threadId: string) => {
    setError(null);
    setSelectedId(threadId);
    await fetchInbox(threadId, false);
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !selectedId || sending) return;

    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/support/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: selectedId, message: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send reply.");
        return;
      }
      setReplyText("");
      setThreads(data.threads ?? threads);
      setMessages(data.messages ?? messages);
    } catch {
      setError("Network error sending reply. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!selectedThread || updatingStatus) return;
    setUpdatingStatus(true);
    setError(null);
    const action = selectedThread.status === "OPEN" ? "resolve" : "reopen";
    try {
      const res = await fetch("/api/dashboard/support/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: selectedThread.id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update status.");
        return;
      }
      setThreads(data.threads ?? threads);
    } catch {
      setError("Network error updating conversation status.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const filteredThreads = useMemo(() => {
    const term = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!term) return true;
      return (
        t.customerName.toLowerCase().includes(term) ||
        t.subject.toLowerCase().includes(term) ||
        t.startedByName.toLowerCase().includes(term) ||
        t.lastMessagePreview.toLowerCase().includes(term)
      );
    });
  }, [threads, statusFilter, search]);

  const openCount = threads.filter((t) => t.status === "OPEN").length;
  const unreadCount = threads.reduce((sum, t) => sum + t.unreadByStaff, 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">Support Chat</h1>
            <span className="rounded-full bg-[#eef9ee] px-2.5 py-0.5 text-xs font-semibold text-[#007e00]">
              {openCount} open
            </span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                {unreadCount} unread
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            View and respond directly to live customer portal support chats.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchInbox(selectedId, false)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#007e00] hover:text-[#007e00] transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingThread ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Split-Pane Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Conversation List */}
        <div className="lg:col-span-4 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] overflow-hidden h-[640px]">
          <div className="flex-shrink-0 border-b border-slate-100 p-3.5 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer or topic..."
                className="w-full rounded-xl border border-slate-200 bg-[#f4f6f9] pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007e00] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#f4f6f9] p-1">
              {(["OPEN", "RESOLVED", "ALL"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === tab
                      ? "bg-white text-[#007e00] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab === "OPEN" ? "Open" : tab === "RESOLVED" ? "Resolved" : "All"}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredThreads.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <MessageCircle className="h-10 w-10 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  No conversations found
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Messages sent from the customer portal chat will appear here automatically.
                </p>
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isSelected = thread.id === selectedId;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => void handleSelectThread(thread.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${
                      isSelected
                        ? "bg-[#eef9ee]/75 border-l-4 border-l-[#007e00]"
                        : "hover:bg-slate-50 border-l-4 border-l-transparent"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#007e00] truncate">
                          {thread.customerName}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                          {thread.subject}
                        </p>
                      </div>
                      <span className="flex-shrink-0 text-[10px] font-medium text-slate-500">
                        {formatTimestamp(thread.lastMessageAt)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <p className="text-xs text-slate-600 truncate">
                        {thread.lastMessagePreview}
                      </p>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {thread.status === "RESOLVED" && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Resolved
                          </span>
                        )}
                        {thread.unreadByStaff > 0 && (
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#007e00] px-1.5 text-[10px] font-bold text-white">
                            {thread.unreadByStaff}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Conversation & Reply Box */}
        <div className="lg:col-span-8 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] overflow-hidden h-[640px]">
          {selectedThread ? (
            <>
              {/* Conversation Header */}
              <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-slate-900 truncate">
                      {selectedThread.subject}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        selectedThread.status === "OPEN"
                          ? "bg-[#eef9ee] text-[#007e00]"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {selectedThread.status === "OPEN" ? "Open" : "Resolved"}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {selectedThread.category}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <Link
                      href={`/dashboard/customers/${selectedThread.customerId}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#007e00] hover:underline"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      {selectedThread.customerName}
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      {selectedThread.startedByName}
                      {selectedThread.startedByEmail
                        ? ` (${selectedThread.startedByEmail})`
                        : ""}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleStatus}
                  disabled={updatingStatus}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedThread.status === "OPEN"
                      ? "border border-slate-200 bg-white text-slate-700 hover:border-[#007e00] hover:text-[#007e00]"
                      : "bg-[#eef9ee] text-[#007e00] hover:bg-[#d5f0d5]"
                  }`}
                >
                  {updatingStatus ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : selectedThread.status === "OPEN" ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  {selectedThread.status === "OPEN" ? "Mark Resolved" : "Reopen Chat"}
                </button>
              </div>

              {/* Message Transcript */}
              <div className="min-h-0 flex-1 overflow-y-auto bg-[#f4f6f9]/65 px-5 py-4 space-y-3">
                {loadingThread && messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-slate-400">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-500">
                    No messages in this conversation yet.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isStaff = msg.senderType === "STAFF";
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isStaff ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs whitespace-pre-wrap break-words ${
                            isStaff
                              ? "bg-[#007e00] text-white rounded-br-sm"
                              : "bg-white border border-slate-200 text-slate-900 rounded-bl-sm"
                          }`}
                        >
                          <p
                            className={`mb-1 text-[11px] font-bold ${
                              isStaff ? "text-white/85" : "text-[#007e00]"
                            }`}
                          >
                            {msg.senderName}
                            {isStaff ? " (Staff)" : " (Customer)"}
                          </p>
                          <p>{msg.body}</p>
                        </div>
                        <span className="mt-1 px-1 text-[11px] text-slate-500">
                          {formatTimestamp(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply Composer */}
              <form
                onSubmit={handleSendReply}
                className="flex-shrink-0 border-t border-slate-200 bg-white p-4 flex items-end gap-3"
              >
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendReply();
                    }
                  }}
                  placeholder={`Reply to ${selectedThread.customerName}... (Enter to send, Shift+Enter for new line)`}
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-[#f4f6f9] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#007e00] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#007e00] px-5 text-sm font-semibold text-white hover:bg-[#006600] disabled:opacity-45 transition-colors flex-shrink-0"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send Reply
                </button>
              </form>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#eef9ee] text-[#007e00]">
                <MessageCircle className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900">
                Select a customer conversation
              </h2>
              <p className="mt-1 max-w-sm text-sm text-slate-600">
                When a customer starts a chat in the Customer Portal, it appears here immediately so
                your team can reply in real time.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
