import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  AlertTriangle,
  Package,
  Clock,
  CheckCircle,
  Search,
  ShieldAlert,
} from "lucide-react";
import { requireMember, STAFF_ROLES, MANAGEMENT_ROLES } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { CustodyExceptionActions } from "./exception-actions";
import type { CustodyExceptionStatus } from "@prisma/client";

const statusStyles: Record<CustodyExceptionStatus, string> = {
  OPEN: "bg-red-100 text-red-700",
  INVESTIGATING: "bg-amber-100 text-amber-700",
  ESCALATED: "bg-purple-100 text-purple-700",
  RESOLVED: "bg-emerald-100 text-emerald-700",
};

const priorityStyles: Record<string, string> = {
  low: "bg-slate-100 text-slate-700",
  medium: "bg-blue-100 text-blue-700",
  high: "bg-amber-100 text-amber-800",
  critical: "bg-red-100 text-red-800",
};

export default async function CustodyExceptionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { organizationId, membership } = await requireMember(undefined, STAFF_ROLES);
  const { id } = await params;

  const exception = await prisma.custodyException.findFirst({
    where: { id, organizationId },
    include: {
      asset: {
        select: {
          id: true,
          assetTag: true,
          category: true,
          manufacturer: true,
          model: true,
          serialNumber: true,
          status: true,
          customer: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!exception) {
    notFound();
  }

  const relatedEvent = exception.relatedCustodyEventId
    ? await prisma.custodyEvent.findFirst({
        where: { id: exception.relatedCustodyEventId, organizationId },
        select: { id: true, reference: true, eventType: true, handoverStatus: true },
      })
    : null;

  const canManage = MANAGEMENT_ROLES.includes(membership.role);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/custody/exceptions"
          className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to Custody Exceptions
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-2xl font-bold text-slate-900">
                {exception.reference}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  statusStyles[exception.status]
                }`}
              >
                {exception.status === "OPEN" && <AlertTriangle className="h-3.5 w-3.5" />}
                {exception.status === "INVESTIGATING" && <Search className="h-3.5 w-3.5" />}
                {exception.status === "ESCALATED" && <ShieldAlert className="h-3.5 w-3.5" />}
                {exception.status === "RESOLVED" && <CheckCircle className="h-3.5 w-3.5" />}
                {exception.status}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                  priorityStyles[exception.priority] || priorityStyles.medium
                }`}
              >
                {exception.priority} priority
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {exception.exceptionType.replace(/_/g, " ")} • Detected{" "}
              {exception.detectedAt.toLocaleString("en-GB")}
              {exception.detectedByName ? ` by ${exception.detectedByName}` : ""}
            </p>
          </div>

          <Link
            href={`/dashboard/assets/${exception.asset.id}`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Package className="h-4 w-4 text-teal-600" />
            View Asset {exception.asset.assetTag}
          </Link>
        </div>
      </div>

      {exception.status !== "RESOLVED" && (
        <CustodyExceptionActions
          exceptionId={exception.id}
          status={exception.status}
          canManage={canManage}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Exception Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Description</p>
                <p className="text-sm text-slate-800 whitespace-pre-wrap">
                  {exception.description}
                </p>
              </div>

              {(exception.expectedValue || exception.actualValue) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold uppercase text-slate-500">Expected</p>
                    <p className="mt-1 text-sm font-medium text-slate-900">
                      {exception.expectedValue || "—"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50/50 p-3">
                    <p className="text-xs font-semibold uppercase text-red-700">Actual Found</p>
                    <p className="mt-1 text-sm font-medium text-red-900">
                      {exception.actualValue || "—"}
                    </p>
                  </div>
                </div>
              )}

              {exception.investigationNotes && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5">
                  <p className="text-xs font-semibold uppercase text-amber-800">
                    Investigation Notes
                    {exception.investigatedByName ? ` — ${exception.investigatedByName}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-amber-950 whitespace-pre-wrap">
                    {exception.investigationNotes}
                  </p>
                </div>
              )}

              {exception.escalationReason && (
                <div className="rounded-lg border border-purple-200 bg-purple-50/60 p-3.5">
                  <p className="text-xs font-semibold uppercase text-purple-800">
                    Escalation Details
                    {exception.escalatedToName ? ` — Escalated to ${exception.escalatedToName}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-purple-950">{exception.escalationReason}</p>
                </div>
              )}

              {exception.status === "RESOLVED" && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CheckCircle className="h-4 w-4 text-emerald-600" />
                    Resolved
                  </div>
                  <p className="mt-1 text-xs text-emerald-800">
                    Resolved by {exception.resolvedByName || "Manager"}
                    {exception.resolvedAt
                      ? ` on ${exception.resolvedAt.toLocaleString("en-GB")}`
                      : ""}
                  </p>
                  {exception.resolutionNotes && (
                    <p className="mt-2 text-sm text-emerald-950 whitespace-pre-wrap">
                      {exception.resolutionNotes}
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-teal-600" />
                Affected Asset
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Asset Tag</p>
                <Link
                  href={`/dashboard/assets/${exception.asset.id}`}
                  className="font-mono font-semibold text-teal-700 hover:underline"
                >
                  {exception.asset.assetTag}
                </Link>
              </div>
              <div>
                <p className="text-xs text-slate-500">Device</p>
                <p className="font-medium text-slate-900">
                  {[exception.asset.manufacturer, exception.asset.model]
                    .filter(Boolean)
                    .join(" ") || exception.asset.category.replace(/_/g, " ")}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Serial Number</p>
                <p className="font-mono text-slate-700">{exception.asset.serialNumber || "N/A"}</p>
              </div>
              {exception.asset.customer && (
                <div>
                  <p className="text-xs text-slate-500">Customer</p>
                  <Link
                    href={`/dashboard/customers/${exception.asset.customer.id}`}
                    className="font-medium text-teal-700 hover:underline"
                  >
                    {exception.asset.customer.name}
                  </Link>
                </div>
              )}
              {relatedEvent && (
                <div className="pt-2 border-t border-slate-200">
                  <p className="text-xs text-slate-500">Related Custody Event</p>
                  <Link
                    href={`/dashboard/custody/${relatedEvent.id}`}
                    className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-teal-700 hover:underline mt-0.5"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {relatedEvent.reference} ({relatedEvent.handoverStatus})
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
