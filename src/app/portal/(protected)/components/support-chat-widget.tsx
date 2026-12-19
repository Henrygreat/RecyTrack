"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  X,
} from "lucide-react";
import type { SupportMessage, SupportThread } from "@/lib/support-chat";

type WidgetView = "list" | "chat" | "new";

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) {
    return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function SupportChatWidget() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<WidgetView>("list");
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New conversation inputs
  const [subject, setSubject] = useState("");
  const [newMessage, setNewMessage] = useState("");
  // Reply input
  const [replyText, setReplyText] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const initializedOpenRef = useRef(false);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;

  const fetchChatState = useCallback(
    async (threadIdToLoad?: string | null, silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (threadIdToLoad) params.set("threadId", threadIdToLoad);
        const query = params.toString();
        const res = await fetch(
          `/api/portal/support/threads${query ? `?${query}` : ""}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          if (!silent) setError("Could not load support chat.");
          return;
        }
        const data = (await res.json()) as {
          threads?: SupportThread[];
          messages?: SupportMessage[];
          unreadTotal?: number;
        };
        const fetchedThreads = data.threads ?? [];
        setThreads(fetchedThreads);
        setUnreadTotal(data.unreadTotal ?? 0);
        if (threadIdToLoad) {
          setMessages(data.messages ?? []);
        }

        // On first open, jump into the latest open chat or start-new composer if none exist
        if (open && !initializedOpenRef.current) {
          initializedOpenRef.current = true;
          const latestOpen =
            fetchedThreads.find((t) => t.status === "OPEN") ?? fetchedThreads[0];
          if (latestOpen) {
            setActiveThreadId(latestOpen.id);
            setView("chat");
            if (threadIdToLoad !== latestOpen.id) {
              const msgRes = await fetch(
                `/api/portal/support/threads?threadId=${encodeURIComponent(latestOpen.id)}`,
                { cache: "no-store" }
              );
              if (msgRes.ok) {
                const msgData = (await msgRes.json()) as {
                  threads?: SupportThread[];
                  messages?: SupportMessage[];
                  unreadTotal?: number;
                };
                setThreads(msgData.threads ?? fetchedThreads);
                setMessages(msgData.messages ?? []);
                setUnreadTotal(msgData.unreadTotal ?? 0);
              }
            }
          } else {
            setView("new");
          }
        }
      } catch {
        if (!silent) setError("Connection issue loading support chat.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [open]
  );

  // Poll for unread badge when closed, or live replies when open
  useEffect(() => {
    const targetThread = open && view === "chat" ? activeThreadId : null;
    void fetchChatState(targetThread, true);

    const intervalMs = open ? 4000 : 15000;
    const interval = window.setInterval(() => {
      void fetchChatState(targetThread, true);
    }, intervalMs);

    return () => window.clearInterval(interval);
  }, [open, view, activeThreadId, fetchChatState]);

  // Auto-scroll to bottom when messages change in active chat
  useEffect(() => {
    if (open && view === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, open, view]);

  const handleOpenThread = async (threadId: string) => {
    setError(null);
    setActiveThreadId(threadId);
    setView("chat");
    await fetchChatState(threadId, false);
  };

  const handleStartNewChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMessage.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/portal/support/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "Live Portal Support",
          subject: subject.trim() || undefined,
          message: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not start chat. Please try again.");
        return;
      }
      setSubject("");
      setNewMessage("");
      setThreads(data.threads ?? []);
      setMessages(data.messages ?? []);
      setActiveThreadId(data.thread?.id ?? null);
      setView("chat");
    } catch {
      setError("Network error sending message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !activeThreadId || sending) return;

    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/portal/support/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: activeThreadId,
          message: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send message. Please try again.");
        return;
      }
      setReplyText("");
      setThreads(data.threads ?? []);
      setMessages(data.messages ?? []);
    } catch {
      setError("Network error sending message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open ? (
        <div className="flex h-[480px] max-h-[80vh] w-[340px] sm:w-[390px] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex flex-shrink-0 items-center justify-between bg-[#007e00] px-4 py-3 text-white">
            <div className="flex items-center gap-2 min-w-0">
              {view !== "list" && threads.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView("list");
                  }}
                  className="rounded-lg p-1 text-white/90 hover:bg-white/15"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full bg-emerald-300" />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {view === "chat" && activeThread
                    ? activeThread.subject
                    : view === "new"
                    ? "New Support Chat"
                    : "Support Chat"}
                </p>
                <p className="text-[11px] text-white/85 truncate">
                  {view === "chat" && activeThread
                    ? activeThread.status === "RESOLVED"
                      ? "Resolved • Reply to reopen"
                      : "Operations & ITAD Help Desk"
                    : "Live messaging with our operations team"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              {view !== "new" && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView("new");
                  }}
                  title="New conversation"
                  aria-label="Start new conversation"
                  className="rounded-lg p-1.5 text-white/90 hover:bg-white/15"
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setError(null);
                }}
                className="rounded-lg p-1.5 text-white/90 hover:bg-white/15"
                aria-label="Close support chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {error && (
            <div className="flex-shrink-0 border-b border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="rounded p-0.5 hover:bg-rose-100"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* VIEW 1: THREAD LIST */}
          {view === "list" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-slate-100">
                {loading && threads.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                ) : threads.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                    <MessageCircle className="h-9 w-9 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      No conversations yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Start a live chat with our operations team about collections, cages, or certificates.
                    </p>
                    <button
                      type="button"
                      onClick={() => setView("new")}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#007e00] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006600]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Start a Chat
                    </button>
                  </div>
                ) : (
                  threads.map((thread) => (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => void handleOpenThread(thread.id)}
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {thread.subject}
                          </p>
                          {thread.status === "RESOLVED" && (
                            <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-emerald-600" />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 truncate">
                          {thread.lastMessagePreview}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        <span className="text-[10px] text-slate-400">
                          {formatShortTime(thread.lastMessageAt)}
                        </span>
                        {thread.unreadByCustomer > 0 && (
                          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#007e00] px-1 text-[10px] font-bold text-white">
                            {thread.unreadByCustomer}
                          </span>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="flex-shrink-0 border-t border-slate-100 p-3 flex items-center justify-between gap-2 bg-slate-50/70">
                <Link
                  href="/portal/help"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#007e00] hover:underline"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  FAQs &amp; Help
                </Link>
                <button
                  type="button"
                  onClick={() => setView("new")}
                  className="inline-flex items-center gap-1 rounded-full bg-[#007e00] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#006600]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Chat
                </button>
              </div>
            </div>
          )}

          {/* VIEW 2: NEW CONVERSATION */}
          {view === "new" && (
            <form
              onSubmit={handleStartNewChat}
              className="flex min-h-0 flex-1 flex-col justify-between p-4 gap-3"
            >
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Send a message to our operations &amp; ITAD support team. Replies will appear right here in real time.
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Subject (optional)
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Collection COLL-0012 or Certificate query"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007e00] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Message *
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="How can we help you today?"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007e00] focus:outline-none resize-none"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="submit"
                  disabled={sending || !newMessage.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007e00] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#006600] disabled:opacity-50"
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Send Message
                </button>
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                  <Link
                    href="/portal/help"
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-1 font-semibold text-[#007e00] hover:underline"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    Browse FAQs
                  </Link>
                  <span>Live reply in this chat</span>
                </div>
              </div>
            </form>
          )}

          {/* VIEW 3: ACTIVE TWO-WAY CHAT */}
          {view === "chat" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#f4f6f9]/60">
                {loading && messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    No messages in this conversation yet.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isCustomer = msg.senderType === "CUSTOMER";
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isCustomer ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs whitespace-pre-wrap break-words ${
                            isCustomer
                              ? "bg-[#007e00] text-white rounded-br-sm"
                              : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                          }`}
                        >
                          {!isCustomer && (
                            <p className="mb-0.5 text-[10px] font-bold text-[#007e00]">
                              {msg.senderName} (Support)
                            </p>
                          )}
                          <p>{msg.body}</p>
                        </div>
                        <span className="mt-0.5 px-1 text-[10px] text-slate-400">
                          {formatShortTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply Input */}
              <form
                onSubmit={handleSendReply}
                className="flex-shrink-0 border-t border-slate-200 bg-white p-2.5 flex items-end gap-2"
              >
                <textarea
                  rows={1}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendReply();
                    }
                  }}
                  placeholder="Write a reply..."
                  className="max-h-24 min-h-[36px] flex-1 resize-none rounded-xl border border-slate-200 bg-[#f4f6f9] px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007e00] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  aria-label="Send reply"
                  className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-[#007e00] text-white hover:bg-[#006600] disabled:opacity-45 transition-colors"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setError(null);
          }}
          className="relative inline-flex items-center gap-2 rounded-full bg-[#007e00] px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-[#006600] transition-all"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 animate-pulse" />
          <MessageCircle className="h-4 w-4" />
          <span>Support Chat</span>
          {unreadTotal > 0 && (
            <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white shadow-sm">
              {unreadTotal > 9 ? "9+" : unreadTotal}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
