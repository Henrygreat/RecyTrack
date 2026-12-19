"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, XCircle, Ban, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  confirmCustodyHandover,
  rejectCustodyHandover,
  cancelCustodyTransfer,
} from "../actions";

interface CustodyEventActionsProps {
  eventId: string;
  reference: string;
  canManage: boolean;
}

export function CustodyEventActions({
  eventId,
  reference,
  canManage,
}: CustodyEventActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [mode, setMode] = useState<"idle" | "confirm" | "reject">("idle");
  const [confirmationMethod, setConfirmationMethod] = useState("manual");
  const [notes, setNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const formData = new FormData();
    formData.set("eventId", eventId);
    formData.set("confirmationMethod", confirmationMethod);
    if (notes.trim()) formData.set("notes", notes.trim());

    startTransition(async () => {
      const res = await confirmCustodyHandover({}, formData);
      if (res.error) {
        setError(res.error);
      } else {
        setMode("idle");
        router.refresh();
      }
    });
  };

  const handleReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      setError("Please enter a reason for rejecting this handover");
      return;
    }
    setError(null);

    const formData = new FormData();
    formData.set("eventId", eventId);
    formData.set("rejectionReason", rejectionReason.trim());

    startTransition(async () => {
      const res = await rejectCustodyHandover({}, formData);
      if (res.error) {
        setError(res.error);
      } else {
        setMode("idle");
        router.refresh();
      }
    });
  };

  const handleCancel = () => {
    if (!window.confirm(`Cancel pending custody transfer ${reference}?`)) return;
    setError(null);

    startTransition(async () => {
      const res = await cancelCustodyTransfer(eventId);
      if (res.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    });
  };

  return (
    <Card className="border-amber-200 bg-amber-50/50">
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-amber-900">
              Handover Pending Confirmation
            </p>
            <p className="text-xs text-amber-800">
              Confirm receipt to update asset custody and warehouse location, or reject with a reason.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => setMode(mode === "confirm" ? "idle" : "confirm")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle className="h-4 w-4" />
              Confirm Handover
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setMode(mode === "reject" ? "idle" : "reject")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>
            {canManage && (
              <button
                type="button"
                disabled={isPending}
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <Ban className="h-3.5 w-3.5" />
                Cancel Transfer
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {mode === "confirm" && (
          <form
            onSubmit={handleConfirm}
            className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Confirmation Method
                </label>
                <select
                  value={confirmationMethod}
                  onChange={(e) => setConfirmationMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="manual">Manual Verification</option>
                  <option value="scan">Barcode / QR Scan</option>
                  <option value="signature">Signed Handover</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Confirmation Notes (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Condition verified at receiving bay..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMode("idle")}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Submit Confirmation
              </button>
            </div>
          </form>
        )}

        {mode === "reject" && (
          <form
            onSubmit={handleReject}
            className="rounded-xl border border-red-200 bg-white p-4 space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Rejection Reason *
              </label>
              <textarea
                rows={2}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Explain why this handover is being rejected (e.g. wrong asset, missing component, damaged)..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMode("idle")}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm Rejection
              </button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
