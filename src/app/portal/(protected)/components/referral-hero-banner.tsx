"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Gift, X, CheckCircle, Loader2, MapPin, Send } from "lucide-react";
import { submitCustomerReferral } from "../portal-features-actions";

interface ReferralHeroBannerProps {
  customerName: string;
  userName?: string;
}

export function ReferralHeroBanner({
  customerName,
  userName,
}: ReferralHeroBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await submitCustomerReferral({
        companyName,
        contactName,
        contactEmail,
        notes: notes || undefined,
      });
      if (res.error) {
        setError(res.error);
      } else {
        setSubmitted(true);
        setCompanyName("");
        setContactName("");
        setContactEmail("");
        setNotes("");
      }
    });
  };

  if (dismissed) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Welcome back{userName ? `, ${userName}` : ""}
          </h1>
          <p className="text-xs text-slate-500">{customerName} Asset Management Portal</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100"
          >
            <Gift className="h-3.5 w-3.5" />
            Refer a Friend
          </button>
          <Link
            href="/portal/sites"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            <MapPin className="h-3.5 w-3.5" />
            Manage Sites
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50 via-cyan-50 to-emerald-50 p-6 shadow-sm">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white/70 hover:text-slate-600"
          aria-label="Dismiss welcome banner"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              {customerName}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Welcome to your asset management portal{userName ? `, ${userName}` : ""}
            </h1>
            <p className="mt-2 text-sm text-slate-600 max-w-xl">
              Manage all your business locations centrally, book free collections or cage deliveries,
              arrange inbound dispatches, and access all Duty of Care compliance documentation.
            </p>
          </div>

          <div className="lg:col-span-5 rounded-xl bg-white/85 backdrop-blur border border-teal-100 p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white flex-shrink-0">
                <Gift className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold text-slate-900">
                  Grow our recycling network — Refer a Friend
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Recommend a partner business to our IT &amp; cage collection service and earn referral credit when they sign up.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setError(null);
                    setShowModal(true);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 transition-colors"
                >
                  Refer a Friend
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Referral Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Gift className="h-5 w-5 text-teal-600" />
                <h2 className="text-base font-semibold text-slate-900">Refer a Friend</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              {submitted ? (
                <div className="text-center py-4">
                  <CheckCircle className="mx-auto h-10 w-10 text-emerald-600" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">
                    Thank you for your referral!
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Our onboarding team has received the referral details and will reach out shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="mt-4 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {error && (
                    <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                      {error}
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                      Company Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Acme Logistics Ltd"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                      Contact Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Alex Taylor"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                      Contact Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="alex@acmelogistics.co.uk"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                      Notes (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Approximate IT volumes or preferred contact time..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                    >
                      {isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Submit Referral
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
