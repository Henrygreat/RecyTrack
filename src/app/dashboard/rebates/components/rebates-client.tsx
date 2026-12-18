"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  PiggyBank,
  Plus,
  CheckCircle,
  Banknote,
  XCircle,
  Loader2,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createCustomerRebate, updateRebateStatus } from "../actions";
import type { RebateStatus } from "@prisma/client";

interface SerializedRebate {
  id: string;
  reference: string;
  status: RebateStatus;
  periodStart: string;
  periodEnd: string;
  assetCount: number;
  totalAssetValue: number;
  rebatePercentage: number;
  calculatedAmount: number;
  adjustments: number;
  finalAmount: number;
  currency: string;
  approvedByName: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  paymentMethod: string | null;
  paymentReference: string | null;
  notes: string | null;
  customer: { id: string; name: string; reference: string };
}

interface RebatesClientProps {
  rebates: SerializedRebate[];
  customers: Array<{
    id: string;
    name: string;
    reference: string;
    defaultRebatePct: number;
  }>;
  canManage: boolean;
}

const REBATE_STATUS_LABELS: Record<RebateStatus, string> = {
  REBATE_CALCULATED: "Calculated",
  REBATE_PENDING_APPROVAL: "Pending Approval",
  REBATE_APPROVED: "Approved",
  REBATE_PAID: "Paid",
  REBATE_CANCELLED: "Cancelled",
};

const REBATE_STATUS_STYLES: Record<RebateStatus, string> = {
  REBATE_CALCULATED: "bg-slate-100 text-slate-700",
  REBATE_PENDING_APPROVAL: "bg-amber-100 text-amber-700",
  REBATE_APPROVED: "bg-blue-100 text-blue-700",
  REBATE_PAID: "bg-green-100 text-green-700",
  REBATE_CANCELLED: "bg-red-100 text-red-700",
};

function formatGBP(pence: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function RebatesClient({
  rebates,
  customers,
  canManage,
}: RebatesClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const firstOfMonthStr = `${todayStr.slice(0, 8)}01`;

  const [customerId, setCustomerId] = useState(customers[0]?.id || "");
  const [periodStart, setPeriodStart] = useState(firstOfMonthStr);
  const [periodEnd, setPeriodEnd] = useState(todayStr);
  const [rebatePercentage, setRebatePercentage] = useState(
    String(customers[0]?.defaultRebatePct ?? 20)
  );
  const [manualAssetValuePounds, setManualAssetValuePounds] = useState("");
  const [adjustmentsPounds, setAdjustmentsPounds] = useState("0");
  const [notes, setNotes] = useState("");

  const filtered = rebates.filter(
    (r) => statusFilter === "ALL" || r.status === statusFilter
  );

  const approvedOwed = rebates
    .filter((r) => r.status === "REBATE_APPROVED")
    .reduce((sum, r) => sum + r.finalAmount, 0);
  const totalPaid = rebates
    .filter((r) => r.status === "REBATE_PAID")
    .reduce((sum, r) => sum + r.finalAmount, 0);
  const pendingReview = rebates.filter(
    (r) => r.status === "REBATE_CALCULATED" || r.status === "REBATE_PENDING_APPROVAL"
  ).length;

  const handleCustomerChange = (nextCustomerId: string) => {
    setCustomerId(nextCustomerId);
    const match = customers.find((c) => c.id === nextCustomerId);
    if (match) {
      setRebatePercentage(String(match.defaultRebatePct));
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await createCustomerRebate({
        customerId,
        periodStart,
        periodEnd,
        rebatePercentage: parseFloat(rebatePercentage) || 0,
        manualAssetValuePounds: manualAssetValuePounds
          ? parseFloat(manualAssetValuePounds)
          : undefined,
        adjustmentsPounds: parseFloat(adjustmentsPounds) || 0,
        notes: notes || undefined,
      });

      if (result.error) {
        setError(result.error);
      } else {
        setShowCreate(false);
        setManualAssetValuePounds("");
        setAdjustmentsPounds("0");
        setNotes("");
        router.refresh();
      }
    });
  };

  const handleTransition = (rebateId: string, status: RebateStatus) => {
    setError(null);
    let paymentMethod: string | undefined;
    let paymentReference: string | undefined;

    if (status === "REBATE_PAID") {
      const ref = window.prompt("Enter payment reference (e.g. BACS transfer ID):", "");
      if (ref === null) return;
      paymentMethod = "BACS";
      paymentReference = ref || undefined;
    }

    startTransition(async () => {
      const result = await updateRebateStatus({
        rebateId,
        status,
        paymentMethod,
        paymentReference,
      });

      if (result.error) {
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Rebates &amp; Buybacks</h1>
          <p className="text-sm text-slate-500 mt-1">
            Calculate, approve, and settle resale value-share rebates for ITAD clients.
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
            Calculate Rebate
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Pending Review</p>
            <p className="mt-2 text-2xl font-bold text-amber-600">{pendingReview}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Approved (Ready to Pay)</p>
            <p className="mt-2 text-2xl font-bold text-blue-600">{formatGBP(approvedOwed)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Total Paid Out</p>
            <p className="mt-2 text-2xl font-bold text-green-600">{formatGBP(totalPaid)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1.5">
        {[
          "ALL",
          "REBATE_CALCULATED",
          "REBATE_PENDING_APPROVAL",
          "REBATE_APPROVED",
          "REBATE_PAID",
        ].map((status) => (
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
            {status === "ALL" ? "All" : REBATE_STATUS_LABELS[status as RebateStatus]}
          </button>
        ))}
      </div>

      {/* Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PiggyBank className="h-4 w-4 text-teal-600" />
            Rebate Statements ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <PiggyBank className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">No rebate statements yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Calculate a period rebate to aggregate realized asset resale value for a customer.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3 text-right">Asset Value</th>
                    <th className="px-4 py-3 text-right">Share</th>
                    <th className="px-4 py-3 text-right">Final Rebate</th>
                    <th className="px-4 py-3">Status</th>
                    {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((rebate) => (
                    <tr key={rebate.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {rebate.reference}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{rebate.customer.name}</div>
                        <div className="text-xs text-slate-400">{rebate.customer.reference}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {new Date(rebate.periodStart).toLocaleDateString("en-GB")} –{" "}
                        {new Date(rebate.periodEnd).toLocaleDateString("en-GB")}
                        <div className="text-slate-400">{rebate.assetCount} assets</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700">
                        {formatGBP(rebate.totalAssetValue)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700">
                        {rebate.rebatePercentage}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatGBP(rebate.finalAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            REBATE_STATUS_STYLES[rebate.status]
                          }`}
                        >
                          {REBATE_STATUS_LABELS[rebate.status]}
                        </span>
                        {rebate.paymentReference && (
                          <div className="mt-1 text-[11px] font-mono text-slate-400">
                            Ref: {rebate.paymentReference}
                          </div>
                        )}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {(rebate.status === "REBATE_CALCULATED" ||
                              rebate.status === "REBATE_PENDING_APPROVAL") && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleTransition(rebate.id, "REBATE_APPROVED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
                              >
                                <CheckCircle className="h-3.5 w-3.5" />
                                Approve
                              </button>
                            )}
                            {rebate.status === "REBATE_APPROVED" && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleTransition(rebate.id, "REBATE_PAID")}
                                className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-green-700"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                Mark Paid
                              </button>
                            )}
                            {rebate.status !== "REBATE_PAID" &&
                              rebate.status !== "REBATE_CANCELLED" && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleTransition(rebate.id, "REBATE_CANCELLED")}
                                  className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  title="Cancel rebate"
                                >
                                  <XCircle className="h-4 w-4" />
                                </button>
                              )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Calculate Rebate Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Calculate Customer Rebate</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Customer *
                </label>
                <select
                  value={customerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Period Start *
                  </label>
                  <input
                    type="date"
                    required
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Period End *
                  </label>
                  <input
                    type="date"
                    required
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Rebate Share (%) *
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    required
                    value={rebatePercentage}
                    onChange={(e) => setRebatePercentage(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Adjustments (£)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={adjustmentsPounds}
                    onChange={(e) => setAdjustmentsPounds(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Manual Asset Resale Value (£, optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={manualAssetValuePounds}
                  onChange={(e) => setManualAssetValuePounds(e.target.value)}
                  placeholder="Leave blank to auto-sum realized AssetRevenue in period"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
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
                  Calculate &amp; Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
