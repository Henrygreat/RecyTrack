import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  ArrowRight,
  Clock,
  CheckCircle,
  XCircle,
  Ban,
  Package,
  User,
  MapPin,
  FileText,
  GitBranch,
} from "lucide-react";
import { requireMember, STAFF_ROLES, MANAGEMENT_ROLES } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { CustodyEventActions } from "./custody-event-actions";
import type { HandoverStatus } from "@prisma/client";

const statusStyles: Record<HandoverStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  CONFIRMED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-red-100 text-red-800",
  CANCELLED: "bg-slate-100 text-slate-600",
};

const eventTypeLabels: Record<string, string> = {
  COLLECTION_HANDOVER: "Collection Handover",
  WAREHOUSE_RECEIPT: "Warehouse Receipt",
  INTERNAL_TRANSFER: "Internal Transfer",
  DISPATCH: "Dispatch",
  RELEASE: "Release",
  RETURN: "Return",
  AUDIT_CHECK: "Audit Check",
  EXCEPTION: "Exception",
};

export default async function CustodyEventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { organizationId, membership } = await requireMember(undefined, STAFF_ROLES);
  const { id } = await params;

  const event = await prisma.custodyEvent.findFirst({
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
          customer: { select: { id: true, name: true, reference: true } },
          warehouseLocation: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });

  if (!event) {
    notFound();
  }

  const relatedEvents = await prisma.custodyEvent.findMany({
    where: {
      organizationId,
      assetId: event.assetId,
    },
    orderBy: { eventDate: "desc" },
    take: 10,
    select: {
      id: true,
      reference: true,
      eventType: true,
      handoverStatus: true,
      fromCustodianName: true,
      toCustodianName: true,
      eventDate: true,
    },
  });

  const canManage = MANAGEMENT_ROLES.includes(membership.role);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/custody"
          className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to Chain of Custody
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-mono text-2xl font-bold text-slate-900">
                {event.reference}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  statusStyles[event.handoverStatus]
                }`}
              >
                {event.handoverStatus === "PENDING" && <Clock className="h-3.5 w-3.5" />}
                {event.handoverStatus === "CONFIRMED" && <CheckCircle className="h-3.5 w-3.5" />}
                {event.handoverStatus === "REJECTED" && <XCircle className="h-3.5 w-3.5" />}
                {event.handoverStatus === "CANCELLED" && <Ban className="h-3.5 w-3.5" />}
                {event.handoverStatus}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {eventTypeLabels[event.eventType] || event.eventType.replace(/_/g, " ")} •{" "}
              Initiated {event.eventDate.toLocaleString("en-GB")}
              {event.initiatedByName ? ` by ${event.initiatedByName}` : ""}
            </p>
          </div>

          <Link
            href={`/dashboard/assets/${event.asset.id}`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Package className="h-4 w-4 text-teal-600" />
            View Asset {event.asset.assetTag}
          </Link>
        </div>
      </div>

      {/* Pending Handover Actions */}
      {event.handoverStatus === "PENDING" && (
        <CustodyEventActions
          eventId={event.id}
          reference={event.reference}
          canManage={canManage}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Handover Transfer Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitBranch className="h-4 w-4 text-teal-600" />
                Transfer Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-11 items-center">
                <div className="sm:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    From (Origin)
                  </p>
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    <User className="h-4 w-4 text-slate-400" />
                    <span>{event.fromCustodianName || "Unassigned / Initial Intake"}</span>
                  </div>
                  {event.fromCustodianType && (
                    <p className="text-xs text-slate-500 capitalize">
                      Role: {event.fromCustodianType.replace(/_/g, " ")}
                    </p>
                  )}
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{event.fromLocationName || "No origin location recorded"}</span>
                  </div>
                </div>

                <div className="sm:col-span-1 flex justify-center">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-50 text-teal-600">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </div>

                <div className="sm:col-span-5 rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                    To (Destination)
                  </p>
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    <User className="h-4 w-4 text-teal-600" />
                    <span>{event.toCustodianName || "Pending recipient"}</span>
                  </div>
                  {event.toCustodianType && (
                    <p className="text-xs text-slate-500 capitalize">
                      Role: {event.toCustodianType.replace(/_/g, " ")}
                    </p>
                  )}
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-teal-600" />
                    <span>{event.toLocationName || "No destination location specified"}</span>
                  </div>
                </div>
              </div>

              {/* Confirmation / Rejection details */}
              {event.handoverStatus === "CONFIRMED" && (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CheckCircle className="h-4 w-4 text-emerald-600" />
                    Handover Confirmed
                  </div>
                  <p className="mt-1 text-xs text-emerald-800">
                    Confirmed by {event.confirmedByName || "Staff"}
                    {event.confirmedAt
                      ? ` on ${event.confirmedAt.toLocaleString("en-GB")}`
                      : ""}
                    {event.confirmationMethod ? ` via ${event.confirmationMethod}` : ""}
                  </p>
                  {event.signatureData && (
                    <div className="mt-3 inline-block rounded-lg border border-emerald-200 bg-white p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={event.signatureData}
                        alt="Custody handover signature"
                        className="max-h-24 w-auto"
                      />
                    </div>
                  )}
                </div>
              )}

              {event.handoverStatus === "REJECTED" && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
                    <XCircle className="h-4 w-4 text-red-600" />
                    Handover Rejected
                  </div>
                  <p className="mt-1 text-xs text-red-800">
                    Rejected by {event.rejectedByName || "Staff"}
                    {event.rejectedAt ? ` on ${event.rejectedAt.toLocaleString("en-GB")}` : ""}
                  </p>
                  {event.rejectionReason && (
                    <p className="mt-2 text-sm text-red-900">{event.rejectionReason}</p>
                  )}
                </div>
              )}

              {event.notes && (
                <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500 mb-1">
                    <FileText className="h-3.5 w-3.5" />
                    Notes
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{event.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Asset Custody History */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Asset Custody Timeline ({relatedEvents.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-slate-100">
                {relatedEvents.map((item) => (
                  <Link
                    key={item.id}
                    href={`/dashboard/custody/${item.id}`}
                    className={`flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50 ${
                      item.id === event.id ? "bg-teal-50/50" : ""
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {item.reference}
                        </span>
                        <span className="text-xs text-slate-500">
                          {eventTypeLabels[item.eventType] || item.eventType.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.fromCustodianName || "Origin"} → {item.toCustodianName || "Destination"}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          statusStyles[item.handoverStatus]
                        }`}
                      >
                        {item.handoverStatus}
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {item.eventDate.toLocaleDateString("en-GB")}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Asset Summary */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-teal-600" />
                Asset Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Asset Tag</p>
                <Link
                  href={`/dashboard/assets/${event.asset.id}`}
                  className="font-mono font-semibold text-teal-700 hover:underline"
                >
                  {event.asset.assetTag}
                </Link>
              </div>
              <div>
                <p className="text-xs text-slate-500">Device</p>
                <p className="font-medium text-slate-900">
                  {[event.asset.manufacturer, event.asset.model].filter(Boolean).join(" ") ||
                    event.asset.category.replace(/_/g, " ")}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Serial Number</p>
                <p className="font-mono text-slate-700">{event.asset.serialNumber || "N/A"}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Asset Status</p>
                <p className="font-medium text-slate-800">
                  {event.asset.status.replace(/_/g, " ")}
                </p>
              </div>
              {event.asset.customer && (
                <div>
                  <p className="text-xs text-slate-500">Customer</p>
                  <Link
                    href={`/dashboard/customers/${event.asset.customer.id}`}
                    className="font-medium text-teal-700 hover:underline"
                  >
                    {event.asset.customer.name}
                  </Link>
                </div>
              )}
              {event.asset.warehouseLocation && (
                <div>
                  <p className="text-xs text-slate-500">Current Warehouse Location</p>
                  <p className="font-medium text-slate-800">
                    {event.asset.warehouseLocation.code} — {event.asset.warehouseLocation.name}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
