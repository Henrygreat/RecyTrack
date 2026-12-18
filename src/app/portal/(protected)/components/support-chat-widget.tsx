"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { MessageCircle, X, Send, CheckCircle, Loader2, HelpCircle } from "lucide-react";
import { submitPortalSupportMessage } from "../portal-features-actions";

export function SupportChatWidget() {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await submitPortalSupportMessage({
        category: "Live Portal Support",
        subject: subject.trim() || "Quick Portal Question",
        message,
      });
      if (res.error) {
        setError(res.error);
      } else {
        setSent(true);
        setSubject("");
        setMessage("");
      }
    });
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open ? (
        <div className="w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between bg-teal-600 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
              <div>
                <p className="text-sm font-semibold">Support Online</p>
                <p className="text-[11px] text-teal-100">Operations &amp; ITAD Help Desk</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setSent(false);
                setError(null);
              }}
              className="rounded-lg p-1 text-teal-100 hover:bg-teal-700 hover:text-white"
              aria-label="Close support chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-4 space-y-3">
            {sent ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center">
                <CheckCircle className="mx-auto h-8 w-8 text-emerald-600" />
                <p className="mt-2 text-sm font-semibold text-emerald-900">Message delivered</p>
                <p className="mt-1 text-xs text-emerald-700">
                  Our team has received your enquiry and will respond via your portal email.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="mt-3 text-xs font-semibold text-teal-700 hover:underline"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSend} className="space-y-3">
                <p className="text-xs text-slate-600">
                  Have a question about a collection, cage delivery, or certificate? Drop us a quick note:
                </p>

                {error && (
                  <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                    {error}
                  </p>
                )}

                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject (e.g. Collection COLL-0012)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
                <textarea
                  rows={3}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type your message..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Start Support Chat
                </button>
              </form>
            )}

            <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between text-xs">
              <Link
                href="/portal/help"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Browse FAQs
              </Link>
              <span className="text-slate-400">Typical reply: &lt; 2 hrs</span>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-teal-700 transition-all"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 animate-pulse" />
          <MessageCircle className="h-4 w-4" />
          <span>Online</span>
        </button>
      )}
    </div>
  );
}
