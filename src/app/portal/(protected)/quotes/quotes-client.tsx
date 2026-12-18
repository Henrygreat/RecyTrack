"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Receipt,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { respondToPortalQuote } from "../commercial-portal-actions";
import type { QuoteStatus } from "@prisma/client";

interface PortalQuoteItem {
  id: string;
  reference: string;
  status: QuoteStatus;
  issueDate: string;
  validUntil: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  description: string | null;
  paymentTerms: string | null;
  collectionId: string | null;
  acceptedByName: string | null;
  respondedAt: string | null;
  items: Array<{
    id: string;
    serviceType: string;
    description: string;
    quantity: number;
    unit: string | null;
    unitPrice: number;
    lineTotal: number;
    taxRate: number;
    taxAmount: number;
  }>;
}

const STATUS_LABELS: Record<QuoteStatus, string> = {
  QUOTE_DRAFT: "Draft",
  QUOTE_SENT: "Awaiting Your Response",
  QUOTE_ACCEPTED: "Accepted",
  QUOTE_REJECTED: "Declined",
  QUOTE_EXPIRED: "Expired",
  QUOTE_SUPERSEDED: "Superseded",
};

const STATUS_STYLES: Record<QuoteStatus, string> = {
  QUOTE_DRAFT: "bg-slate-100 text-slate-700",
  QUOTE_SENT: "bg-blue-100 text-blue-700",
  QUOTE_ACCEPTED: "bg-emerald-100 text-emerald-700",
  QUOTE_REJECTED: "bg-red-100 text-red-700",
  QUOTE_EXPIRED: "bg-amber-100 text-amber-700",
  QUOTE_SUPERSEDED: "bg-purple-100 text-purple-700",
};

function formatGBP(pence: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function PortalQuotesClient({ quotes }: { quotes: PortalQuoteItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [expandedId, setExpandedId] = useState<string | null>(quotes[0]?.id || null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleDecision = (quote: PortalQuoteItem, decision: "ACCEPT" | "DECLINE") => {
    setError(null);
    setNotice(null);
    const notes =
      decision === "DECLINE"
        ? window.prompt("Optional reason for declining this quote:", "")
        : window.prompt(
            `Confirm acceptance of ${quote.reference} (${formatGBP(
              quote.totalAmount
            )}). Optional PO number / notes:`,
            ""
          );
    if (notes === null) return;

    startTransition(async () => {
      const res = await respondToPortalQuote({
        quoteId: quote.id,
        decision,
        notes: notes || undefined,
      });
      if (res.error) {
        setError(res.error);
      } else {
        setNotice(
          decision === "ACCEPT"
            ? `Quote ${quote.reference} accepted. Our operations team has been notified.`
            : `Quote ${quote.reference} marked as declined.`
        );
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Quotes &amp; Valuations</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review and approve service quotes and equipment buyback proposals.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4 text-teal-600" />
            Your Quotes ({quotes.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {quotes.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <Receipt className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">No quotes yet</p>
              <p className="mt-1 text-xs text-slate-500">
                When our team sends you a buyback offer or custom service quote, it will appear here for one-click approval.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {quotes.map((quote) => {
                const isExpanded = expandedId === quote.id;
                return (
                  <div key={quote.id} className="p-5 hover:bg-slate-50/60">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {quote.reference}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              STATUS_STYLES[quote.status]
                            }`}
                          >
                            {STATUS_LABELS[quote.status]}
                          </span>
                          {quote.collectionId && (
                            <Link
                              href={`/portal/collections/${quote.collectionId}`}
                              className="text-xs text-teal-700 hover:underline"
                            >
                              View Collection
                            </Link>
                          )}
                        </div>
                        {quote.description && (
                          <p className="mt-1 text-sm text-slate-700">{quote.description}</p>
                        )}
                        <p className="mt-1 text-xs text-slate-500">
                          Issued {new Date(quote.issueDate).toLocaleDateString("en-GB")} • Valid
                          until {new Date(quote.validUntil).toLocaleDateString("en-GB")}
                          {quote.paymentTerms ? ` • ${quote.paymentTerms}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-base font-bold font-mono text-slate-900">
                            {formatGBP(quote.totalAmount)}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            incl. {formatGBP(quote.taxAmount)} VAT
                          </p>
                        </div>

                        {quote.status === "QUOTE_SENT" && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDecision(quote, "ACCEPT")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {isPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle className="h-3.5 w-3.5" />
                              )}
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDecision(quote, "DECLINE")}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Decline
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : quote.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70"
                          aria-label="Toggle quote breakdown"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-left text-xs uppercase text-slate-500">
                              <th className="pb-2">Item</th>
                              <th className="pb-2 text-right">Qty</th>
                              <th className="pb-2 text-right">Unit Price</th>
                              <th className="pb-2 text-right">VAT</th>
                              <th className="pb-2 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {quote.items.map((item) => (
                              <tr key={item.id}>
                                <td className="py-2">
                                  <p className="font-medium text-slate-900">{item.description}</p>
                                  <p className="text-xs text-slate-400">
                                    {item.serviceType.replace(/_/g, " ")}
                                  </p>
                                </td>
                                <td className="py-2 text-right text-slate-600">
                                  {item.quantity} {item.unit || ""}
                                </td>
                                <td className="py-2 text-right font-mono text-slate-700">
                                  {formatGBP(item.unitPrice)}
                                </td>
                                <td className="py-2 text-right text-slate-600">{item.taxRate}%</td>
                                <td className="py-2 text-right font-mono font-semibold text-slate-900">
                                  {formatGBP(item.lineTotal + item.taxAmount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {quote.acceptedByName && (
                          <p className="mt-3 text-xs text-slate-500">
                            Response recorded by {quote.acceptedByName}
                            {quote.respondedAt
                              ? ` on ${new Date(quote.respondedAt).toLocaleDateString("en-GB")}`
                              : ""}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
