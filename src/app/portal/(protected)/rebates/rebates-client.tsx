"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  PiggyBank,
  Banknote,
  CheckCircle,
  Download,
  Loader2,
  Tag,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requestRebatePayout } from "../commercial-portal-actions";
import type { RebateStatus } from "@prisma/client";

interface PortalRebateItem {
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
  paidAt: string | null;
  paymentMethod: string | null;
  paymentReference: string | null;
  notes: string | null;
}

const STATUS_LABELS: Record<RebateStatus, string> = {
  REBATE_CALCULATED: "Calculated",
  REBATE_PENDING_APPROVAL: "In Review",
  REBATE_APPROVED: "Approved — Ready to Pay",
  REBATE_PAID: "Paid",
  REBATE_CANCELLED: "Cancelled",
};

const STATUS_STYLES: Record<RebateStatus, string> = {
  REBATE_CALCULATED: "bg-slate-100 text-slate-700",
  REBATE_PENDING_APPROVAL: "bg-amber-100 text-amber-700",
  REBATE_APPROVED: "bg-blue-100 text-blue-700",
  REBATE_PAID: "bg-emerald-100 text-emerald-700",
  REBATE_CANCELLED: "bg-red-100 text-red-700",
};

function formatGBP(pence: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function PortalRebatesClient({ rebates }: { rebates: PortalRebateItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const readyToPay = rebates
    .filter((r) => r.status === "REBATE_APPROVED")
    .reduce((sum, r) => sum + r.finalAmount, 0);
  const totalPaid = rebates
    .filter((r) => r.status === "REBATE_PAID")
    .reduce((sum, r) => sum + r.finalAmount, 0);
  const pendingTotal = rebates
    .filter((r) => r.status === "REBATE_CALCULATED" || r.status === "REBATE_PENDING_APPROVAL")
    .reduce((sum, r) => sum + r.finalAmount, 0);

  const handleRequestPayout = (rebate: PortalRebateItem) => {
    setError(null);
    setNotice(null);
    const ref = window.prompt(
      `Request BACS payout for ${rebate.reference} (${formatGBP(
        rebate.finalAmount
      )}).\nOptional invoice / remittance reference:`,
      ""
    );
    if (ref === null) return;

    startTransition(async () => {
      const res = await requestRebatePayout({
        rebateId: rebate.id,
        payoutMethod: "BACS",
        accountReference: ref || undefined,
      });
      if (res.error) {
        setError(res.error);
      } else {
        setNotice(`Payout request sent for ${rebate.reference}. Our finance team will process your BACS transfer.`);
        router.refresh();
      }
    });
  };

  const handleDownloadCsv = () => {
    const headers = [
      "Reference",
      "Period Start",
      "Period End",
      "Assets",
      "Total Resale Value (GBP)",
      "Share (%)",
      "Final Rebate (GBP)",
      "Status",
      "Payment Ref",
    ];
    const rows = rebates.map((r) => [
      r.reference,
      r.periodStart.slice(0, 10),
      r.periodEnd.slice(0, 10),
      String(r.assetCount),
      (r.totalAssetValue / 100).toFixed(2),
      String(r.rebatePercentage),
      (r.finalAmount / 100).toFixed(2),
      STATUS_LABELS[r.status],
      r.paymentReference || "",
    ]);
    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rebate_statements_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rebate Statements &amp; Payouts</h1>
          <p className="text-sm text-slate-500 mt-1">
            Review period buyback statements, track approval status, and request BACS settlement.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {rebates.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          <Link
            href="/portal/funds"
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Tag className="h-3.5 w-3.5" />
            Sell Equipment
          </Link>
        </div>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Approved (Ready to Pay)</p>
            <p className="mt-2 text-2xl font-bold text-blue-600 font-mono">
              {formatGBP(readyToPay)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Pending Review</p>
            <p className="mt-2 text-2xl font-bold text-amber-600 font-mono">
              {formatGBP(pendingTotal)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Total Paid Out</p>
            <p className="mt-2 text-2xl font-bold text-emerald-600 font-mono">
              {formatGBP(totalPaid)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PiggyBank className="h-4 w-4 text-teal-600" />
            Statements ({rebates.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {rebates.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <PiggyBank className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">No rebate statements yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Once your retired IT hardware is resold, periodic rebate statements will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3 text-right">Resale Value</th>
                    <th className="px-4 py-3 text-right">Your Share</th>
                    <th className="px-4 py-3 text-right">Payout</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rebates.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {r.reference}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {new Date(r.periodStart).toLocaleDateString("en-GB")} –{" "}
                        {new Date(r.periodEnd).toLocaleDateString("en-GB")}
                        <div className="text-slate-400">{r.assetCount} resold assets</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700">
                        {formatGBP(r.totalAssetValue)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {r.rebatePercentage}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatGBP(r.finalAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            STATUS_STYLES[r.status]
                          }`}
                        >
                          {STATUS_LABELS[r.status]}
                        </span>
                        {r.paymentReference && (
                          <div className="mt-1 text-[11px] font-mono text-slate-400">
                            {r.paymentMethod || "BACS"}: {r.paymentReference}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {r.status === "REBATE_APPROVED" && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRequestPayout(r)}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                          >
                            {isPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Banknote className="h-3.5 w-3.5" />
                            )}
                            Request Payout
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
