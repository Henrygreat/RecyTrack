"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Receipt,
  Plus,
  Send,
  CheckCircle,
  XCircle,
  Trash2,
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
  Search,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createQuote, updateQuoteStatus, deleteDraftQuote } from "../actions";
import type { QuoteStatus, ServiceType } from "@prisma/client";

interface SerializedQuote {
  id: string;
  reference: string;
  status: QuoteStatus;
  issueDate: string;
  validUntil: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  description: string | null;
  paymentTerms: string | null;
  collectionId: string | null;
  acceptedByName: string | null;
  respondedAt: string | null;
  createdByName: string | null;
  customer: { id: string; name: string; reference: string };
  items: Array<{
    id: string;
    serviceType: ServiceType;
    description: string;
    quantity: number;
    unit: string | null;
    unitPrice: number;
    lineTotal: number;
    taxRate: number;
    taxAmount: number;
  }>;
}

interface QuotesClientProps {
  quotes: SerializedQuote[];
  customers: Array<{ id: string; name: string; reference: string }>;
  collections: Array<{
    id: string;
    reference: string;
    customerId: string;
    customerName: string;
  }>;
  canManage: boolean;
}

const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  QUOTE_DRAFT: "Draft",
  QUOTE_SENT: "Sent",
  QUOTE_ACCEPTED: "Accepted",
  QUOTE_REJECTED: "Rejected",
  QUOTE_EXPIRED: "Expired",
  QUOTE_SUPERSEDED: "Superseded",
};

const QUOTE_STATUS_STYLES: Record<QuoteStatus, string> = {
  QUOTE_DRAFT: "bg-slate-100 text-slate-700",
  QUOTE_SENT: "bg-blue-100 text-blue-700",
  QUOTE_ACCEPTED: "bg-green-100 text-green-700",
  QUOTE_REJECTED: "bg-red-100 text-red-700",
  QUOTE_EXPIRED: "bg-amber-100 text-amber-700",
  QUOTE_SUPERSEDED: "bg-purple-100 text-purple-700",
};

const SERVICE_OPTIONS: Array<{ value: ServiceType; label: string }> = [
  { value: "COLLECTION", label: "Collection Service" },
  { value: "TRANSPORT_SCHEDULED", label: "Scheduled Transport" },
  { value: "TRANSPORT_DEDICATED", label: "Dedicated Transport" },
  { value: "TRANSPORT_URGENT", label: "Urgent Transport" },
  { value: "DATA_ERASURE_STANDARD", label: "Standard Data Erasure" },
  { value: "DATA_ERASURE_CERTIFIED", label: "Certified Data Erasure" },
  { value: "PHYSICAL_DESTRUCTION", label: "Physical Media Destruction" },
  { value: "INSPECTION", label: "Asset Inspection" },
  { value: "STORAGE", label: "Warehouse Storage" },
  { value: "RECYCLING", label: "WEEE Recycling Processing" },
  { value: "DOCUMENTATION", label: "Compliance Documentation" },
];

function formatGBP(pence: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

interface DraftLineItem {
  serviceType: ServiceType;
  description: string;
  quantity: number;
  unit: string;
  unitPricePounds: string;
  taxRate: string;
}

export function QuotesClient({
  quotes,
  customers,
  collections,
  canManage,
}: QuotesClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create quote form state
  const [customerId, setCustomerId] = useState(customers[0]?.id || "");
  const [collectionId, setCollectionId] = useState("");
  const [validDays, setValidDays] = useState("30");
  const [paymentTerms, setPaymentTerms] = useState("NET 30");
  const [description, setDescription] = useState("");
  const [items, setItems] = useState<DraftLineItem[]>([
    {
      serviceType: "TRANSPORT_DEDICATED",
      description: "Dedicated IT Collection Vehicle",
      quantity: 1,
      unit: "trip",
      unitPricePounds: "150.00",
      taxRate: "20",
    },
  ]);

  const customerCollections = collections.filter((c) => c.customerId === customerId);

  const filteredQuotes = quotes.filter((q) => {
    if (statusFilter !== "ALL" && q.status !== statusFilter) return false;
    if (search.trim()) {
      const term = search.toLowerCase();
      return (
        q.reference.toLowerCase().includes(term) ||
        q.customer.name.toLowerCase().includes(term) ||
        (q.description?.toLowerCase().includes(term) ?? false)
      );
    }
    return true;
  });

  // KPI calculations
  const sentCount = quotes.filter((q) => q.status === "QUOTE_SENT").length;
  const acceptedQuotes = quotes.filter((q) => q.status === "QUOTE_ACCEPTED");
  const acceptedValue = acceptedQuotes.reduce((sum, q) => sum + q.totalAmount, 0);
  const decidedCount = quotes.filter(
    (q) => q.status === "QUOTE_ACCEPTED" || q.status === "QUOTE_REJECTED"
  ).length;
  const conversionRate =
    decidedCount > 0 ? Math.round((acceptedQuotes.length / decidedCount) * 100) : 0;

  // Draft live totals
  const draftTotals = items.reduce(
    (acc, item) => {
      const pricePence = Math.round((parseFloat(item.unitPricePounds) || 0) * 100);
      const qty = Math.max(1, item.quantity || 1);
      const lineTotal = pricePence * qty;
      const vatRate = parseFloat(item.taxRate) || 0;
      const vat = Math.round(lineTotal * (vatRate / 100));
      return {
        subtotal: acc.subtotal + lineTotal,
        tax: acc.tax + vat,
        total: acc.total + lineTotal + vat,
      };
    },
    { subtotal: 0, tax: 0, total: 0 }
  );

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        serviceType: "DATA_ERASURE_CERTIFIED",
        description: "Certified Data Erasure",
        quantity: 1,
        unit: "items",
        unitPricePounds: "5.00",
        taxRate: "20",
      },
    ]);
  };

  const updateItemRow = (index: number, patch: Partial<DraftLineItem>) => {
    setItems((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const removeItemRow = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateQuote = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await createQuote({
        customerId,
        collectionId: collectionId || undefined,
        validDays: parseInt(validDays, 10) || 30,
        paymentTerms,
        description: description || undefined,
        items: items.map((i) => ({
          serviceType: i.serviceType,
          description: i.description,
          quantity: i.quantity,
          unit: i.unit || undefined,
          unitPricePounds: parseFloat(i.unitPricePounds) || 0,
          taxRate: parseFloat(i.taxRate) || 0,
        })),
      });

      if (result.error) {
        setError(result.error);
      } else {
        setShowCreate(false);
        setDescription("");
        setCollectionId("");
        router.refresh();
      }
    });
  };

  const handleStatusChange = (quoteId: string, status: QuoteStatus) => {
    setError(null);
    let acceptedByName: string | undefined;
    if (status === "QUOTE_ACCEPTED") {
      const name = window.prompt("Accepted by (customer contact name):", "");
      if (name === null) return;
      acceptedByName = name || "Customer Approved";
    }

    startTransition(async () => {
      const result = await updateQuoteStatus({ quoteId, status, acceptedByName });
      if (result.error) {
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  };

  const handleDelete = (quoteId: string) => {
    if (!window.confirm("Delete this draft quote?")) return;
    startTransition(async () => {
      const result = await deleteDraftQuote(quoteId);
      if (result.error) {
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quotes &amp; Pricing Proposals</h1>
          <p className="text-sm text-slate-500 mt-1">
            Create, send, and track chargeable collection and data destruction quotes.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            disabled={customers.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            New Quote
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Total Quotes</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{quotes.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Awaiting Response</p>
            <p className="mt-2 text-2xl font-bold text-blue-600">{sentCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Accepted Value</p>
            <p className="mt-2 text-2xl font-bold text-green-600">{formatGBP(acceptedValue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Conversion Rate</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{conversionRate}%</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {["ALL", "QUOTE_DRAFT", "QUOTE_SENT", "QUOTE_ACCEPTED", "QUOTE_REJECTED"].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === status
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {status === "ALL" ? "All" : QUOTE_STATUS_LABELS[status as QuoteStatus]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference or customer..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Quotes Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4 text-teal-600" />
            Quotations ({filteredQuotes.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filteredQuotes.length === 0 ? (
            <div className="py-12 text-center">
              <Receipt className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">No quotes found</p>
              <p className="mt-1 text-xs text-slate-500">
                Create a quote for dedicated collections, certified erasure, or custom ITAD services.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredQuotes.map((quote) => {
                const isExpanded = expandedId === quote.id;
                return (
                  <div key={quote.id} className="p-4 hover:bg-slate-50/60">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {quote.reference}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              QUOTE_STATUS_STYLES[quote.status]
                            }`}
                          >
                            {QUOTE_STATUS_LABELS[quote.status]}
                          </span>
                          {quote.collectionId && (
                            <Link
                              href={`/dashboard/collections/${quote.collectionId}`}
                              className="text-xs text-teal-600 hover:underline"
                            >
                              View Collection
                            </Link>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-800">
                          {quote.customer.name}{" "}
                          <span className="text-xs font-normal text-slate-400">
                            ({quote.customer.reference})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          Issued {new Date(quote.issueDate).toLocaleDateString("en-GB")} • Valid until{" "}
                          {new Date(quote.validUntil).toLocaleDateString("en-GB")}
                          {quote.paymentTerms ? ` • ${quote.paymentTerms}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-base font-bold text-slate-900">
                            {formatGBP(quote.totalAmount)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            incl. {formatGBP(quote.taxAmount)} VAT
                          </p>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1.5">
                            {quote.status === "QUOTE_DRAFT" && (
                              <>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleStatusChange(quote.id, "QUOTE_SENT")}
                                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  Mark Sent
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleDelete(quote.id)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  title="Delete draft"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            {quote.status === "QUOTE_SENT" && (
                              <>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleStatusChange(quote.id, "QUOTE_ACCEPTED")}
                                  className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-700"
                                >
                                  <CheckCircle className="h-3.5 w-3.5" />
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleStatusChange(quote.id, "QUOTE_REJECTED")}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : quote.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                          aria-label="Toggle quote line items"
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
                      <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4">
                        {quote.description && (
                          <p className="mb-3 text-sm text-slate-600">{quote.description}</p>
                        )}
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b text-left text-xs uppercase text-slate-500">
                                <th className="pb-2">Service</th>
                                <th className="pb-2">Description</th>
                                <th className="pb-2 text-right">Qty</th>
                                <th className="pb-2 text-right">Unit Price</th>
                                <th className="pb-2 text-right">VAT</th>
                                <th className="pb-2 text-right">Line Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {quote.items.map((item) => (
                                <tr key={item.id}>
                                  <td className="py-2 text-xs text-slate-500">
                                    {item.serviceType.replace(/_/g, " ")}
                                  </td>
                                  <td className="py-2 font-medium text-slate-800">
                                    {item.description}
                                  </td>
                                  <td className="py-2 text-right text-slate-600">
                                    {item.quantity} {item.unit || ""}
                                  </td>
                                  <td className="py-2 text-right font-mono text-slate-700">
                                    {formatGBP(item.unitPrice)}
                                  </td>
                                  <td className="py-2 text-right text-slate-600">
                                    {item.taxRate}%
                                  </td>
                                  <td className="py-2 text-right font-mono font-medium text-slate-900">
                                    {formatGBP(item.lineTotal + item.taxAmount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {quote.acceptedByName && (
                          <p className="mt-3 text-xs text-green-700">
                            Accepted by {quote.acceptedByName}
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

      {/* Create Quote Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Create New Quote</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateQuote} className="space-y-5 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Customer *
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      setCollectionId("");
                    }}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.reference})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Linked Collection (optional)
                  </label>
                  <select
                    value={collectionId}
                    onChange={(e) => setCollectionId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">None (Standalone quote)</option>
                    {customerCollections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.reference}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Validity (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={validDays}
                    onChange={(e) => setValidDays(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Payment Terms
                  </label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Summary / Scope
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Dedicated ITAD collection + certified erasure for HQ refresh"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Line Items
                  </label>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line
                  </button>
                </div>

                <div className="space-y-3">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <select
                          value={item.serviceType}
                          onChange={(e) =>
                            updateItemRow(idx, {
                              serviceType: e.target.value as ServiceType,
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {SERVICE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          value={item.description}
                          onChange={(e) =>
                            updateItemRow(idx, { description: e.target.value })
                          }
                          placeholder="Line description"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-2 items-center">
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) =>
                            updateItemRow(idx, {
                              quantity: parseInt(e.target.value, 10) || 1,
                            })
                          }
                          placeholder="Qty"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={item.unitPricePounds}
                          onChange={(e) =>
                            updateItemRow(idx, { unitPricePounds: e.target.value })
                          }
                          placeholder="Unit £"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={100}
                          value={item.taxRate}
                          onChange={(e) =>
                            updateItemRow(idx, { taxRate: e.target.value })
                          }
                          placeholder="VAT %"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-700">
                            {formatGBP(
                              Math.round((parseFloat(item.unitPricePounds) || 0) * 100) *
                                Math.max(1, item.quantity)
                            )}
                          </span>
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeItemRow(idx)}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals Preview */}
              <div className="rounded-xl bg-slate-900 p-4 text-white">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatGBP(draftTotals.subtotal)}</span>
                </div>
                <div className="mt-1 flex justify-between text-xs text-slate-300">
                  <span>VAT</span>
                  <span className="font-mono">{formatGBP(draftTotals.tax)}</span>
                </div>
                <div className="mt-2 flex justify-between border-t border-slate-700 pt-2 text-sm font-bold">
                  <span>Total Quote</span>
                  <span className="font-mono text-teal-400">
                    {formatGBP(draftTotals.total)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Draft Quote
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
