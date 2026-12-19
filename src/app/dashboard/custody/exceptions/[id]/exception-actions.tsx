"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, ShieldAlert, CheckCircle, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  updateExceptionStatus,
  escalateException,
  resolveException,
} from "../../actions";
import type { CustodyExceptionStatus } from "@prisma/client";

interface CustodyExceptionActionsProps {
  exceptionId: string;
  status: CustodyExceptionStatus;
  canManage: boolean;
}

export function CustodyExceptionActions({
  exceptionId,
  status,
  canManage,
}: CustodyExceptionActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [mode, setMode] = useState<"idle" | "investigate" | "escalate" | "resolve">("idle");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleInvestigate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await updateExceptionStatus(exceptionId, "INVESTIGATING", notes.trim() || undefined);
      if (res.error) setError(res.error);
      else {
        setMode("idle");
        setNotes("");
        router.refresh();
      }
    });
  };

  const handleEscalate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notes.trim()) {
      setError("Please provide an escalation reason");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await escalateException(exceptionId, notes.trim());
      if (res.error) setError(res.error);
      else {
        setMode("idle");
        setNotes("");
        router.refresh();
      }
    });
  };

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notes.trim()) {
      setError("Please provide resolution notes");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("exceptionId", exceptionId);
    formData.set("resolutionNotes", notes.trim());

    startTransition(async () => {
      const res = await resolveException({}, formData);
      if (res.error) setError(res.error);
      else {
        setMode("idle");
        setNotes("");
        router.refresh();
      }
    });
  };

  return (
    <Card className="border-slate-200 bg-slate-50/70">
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-800">Exception Workflow Actions</p>
          <div className="flex flex-wrap items-center gap-2">
            {status === "OPEN" && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setNotes("");
                  setMode(mode === "investigate" ? "idle" : "investigate");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Search className="h-3.5 w-3.5" />
                Start Investigation
              </button>
            )}
            {canManage && status !== "ESCALATED" && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setNotes("");
                  setMode(mode === "escalate" ? "idle" : "escalate");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Escalate
              </button>
            )}
            {canManage && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setNotes("");
                  setMode(mode === "resolve" ? "idle" : "resolve");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Resolve Exception
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {mode !== "idle" && (
          <form
            onSubmit={
              mode === "investigate"
                ? handleInvestigate
                : mode === "escalate"
                ? handleEscalate
                : handleResolve
            }
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
          >
            <label className="block text-xs font-semibold uppercase text-slate-600">
              {mode === "investigate"
                ? "Investigation Notes (optional)"
                : mode === "escalate"
                ? "Escalation Reason *"
                : "Resolution Notes *"}
            </label>
            <textarea
              rows={3}
              required={mode !== "investigate"}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                mode === "investigate"
                  ? "Initial findings, warehouse checks, or witness follow-up..."
                  : mode === "escalate"
                  ? "Why this exception requires critical escalation..."
                  : "Document how the custody discrepancy was resolved..."
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save
              </button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
