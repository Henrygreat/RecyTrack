import Link from "next/link";
import {
  ChevronRight,
  Users,
  Truck,
  Plus,
  Calendar,
} from "lucide-react";
import { requireMember } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getUserDashboardShortcuts } from "@/lib/dashboard-shortcuts";
import {
  OverallInsightsChart,
  ActivityReportCard,
  type MonthlyInsightPoint,
  type ActivityTrendPoint,
} from "./DashboardCharts";
import { MyShortcutsSection } from "./components/my-shortcuts-section";

function RingGauge({
  value,
  percentage,
  size = 120,
  strokeWidth = 10,
  color = "#007e00",
  trackColor = "#eceff6",
}: {
  value: string | number;
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-lg font-bold text-slate-900 tabular-nums">{value}</span>
    </div>
  );
}

const DOT_COLORS = ["#007e00", "#ef8663", "#f6b868", "#7d82b8"];

export default async function Dashboard() {
  const { userId, organizationId, membership } = await requireMember();

  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 6);

  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    customerCount,
    collectionCount,
    assetCount,
    issuedCertCount,
    pendingCollections,
    inTransitCount,
    completedCollections,
    openQuotesCount,
    verifiedMediaCount,
    totalMediaCount,
    upcomingCollections,
    recentCollections,
    weeklyCollections,
    weeklyAssets,
    sixMonthCollections,
    sixMonthAssets,
    savedShortcuts,
  ] = await Promise.all([
    prisma.customer.count({ where: { organizationId } }),
    prisma.collection.count({ where: { organizationId } }),
    prisma.asset.count({ where: { organizationId } }),
    prisma.certificate.count({ where: { organizationId, status: "ISSUED" } }),
    prisma.collection.count({
      where: {
        organizationId,
        status: { in: ["REQUESTED", "CONFIRMED", "APPROVED", "SCHEDULED", "ASSIGNED"] },
      },
    }),
    prisma.collection.count({
      where: {
        organizationId,
        status: { in: ["IN_TRANSIT", "COLLECTED"] },
      },
    }),
    prisma.collection.count({
      where: {
        organizationId,
        status: "COMPLETED",
      },
    }),
    prisma.quote.count({
      where: {
        organizationId,
        status: { in: ["QUOTE_DRAFT", "QUOTE_SENT"] },
      },
    }),
    prisma.storageMedia.count({
      where: {
        organizationId,
        sanitisationStatus: { in: ["VERIFIED", "DESTROYED", "ERASURE_PASSED"] },
      },
    }),
    prisma.storageMedia.count({ where: { organizationId } }),
    prisma.collection.findMany({
      where: {
        organizationId,
        status: { in: ["REQUESTED", "CONFIRMED", "APPROVED", "SCHEDULED", "ASSIGNED"] },
      },
      include: {
        customer: { select: { name: true } },
        routeDate: { select: { serviceDate: true } },
      },
      orderBy: [{ scheduledDate: "asc" }, { createdAt: "desc" }],
      take: 4,
    }),
    prisma.collection.findMany({
      where: { organizationId },
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.collection.findMany({
      where: { organizationId, createdAt: { gte: weekAgo } },
      select: { createdAt: true },
    }),
    prisma.asset.findMany({
      where: { organizationId, createdAt: { gte: weekAgo } },
      select: { createdAt: true },
    }),
    prisma.collection.findMany({
      where: { organizationId, createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true },
    }),
    prisma.asset.findMany({
      where: { organizationId, createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true },
    }),
    getUserDashboardShortcuts(userId, organizationId, membership.role),
  ]);

  // Build 7-day trend series for Activity Report
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const activityData: ActivityTrendPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    activityData.push({
      name: dayNames[d.getDay()],
      collections: weeklyCollections.filter((c) => c.createdAt.toISOString().slice(0, 10) === key)
        .length,
      assets: weeklyAssets.filter((a) => a.createdAt.toISOString().slice(0, 10) === key).length,
    });
  }

  // Build 6-month stacked bar series for Overall Insights
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthlyInsights: MonthlyInsightPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = dt.getFullYear();
    const m = dt.getMonth();
    const cols = sixMonthCollections.filter(
      (c) => c.createdAt.getFullYear() === y && c.createdAt.getMonth() === m
    ).length;
    const asts = sixMonthAssets.filter(
      (a) => a.createdAt.getFullYear() === y && a.createdAt.getMonth() === m
    ).length;
    monthlyInsights.push({
      month: monthNames[m],
      collections: cols,
      assets: asts,
      capacity: Math.max(2, Math.round((cols + asts) * 0.25)),
    });
  }

  // Calculate days until next scheduled collection
  const nextScheduled = upcomingCollections.find((c) => c.scheduledDate || c.routeDate?.serviceDate);
  const nextDate = nextScheduled?.scheduledDate || nextScheduled?.routeDate?.serviceDate || null;
  let nextScheduleDisplay = "—";
  if (nextDate) {
    const diffDays = Math.max(
      0,
      Math.ceil((new Date(nextDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    );
    nextScheduleDisplay = diffDays === 0 ? "Today" : `${diffDays}d`;
  }

  const compliancePct =
    totalMediaCount > 0 ? Math.round((verifiedMediaCount / totalMediaCount) * 100) : 100;
  const completedRate =
    collectionCount > 0 ? Math.round((completedCollections / collectionCount) * 100) : 0;

  const deadlineList = upcomingCollections.length > 0 ? upcomingCollections : recentCollections;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* CENTER MAIN COLUMN */}
      <div className="xl:col-span-8 space-y-5">
        {/* Section Title Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Overview</h1>
            <p className="text-xs font-medium text-slate-600">{membership.organization.name} • Live Operations</p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link
              href="/dashboard/routes"
              className="text-slate-600 hover:text-[#007e00] transition-colors inline-flex items-center gap-1"
            >
              <Calendar className="h-3.5 w-3.5" />
              Routes
            </Link>
            <Link
              href="/dashboard/collections/new"
              className="inline-flex items-center gap-1 rounded-full bg-[#007e00] px-3.5 py-1.5 text-white hover:bg-[#006600] transition-colors shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Book Collection
            </Link>
          </div>
        </div>

        {/* 4 Vibrant Bento Overview Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Tile 1: Main Brand Green #007e00 */}
          <Link
            href="/dashboard/collections"
            className="group relative overflow-hidden rounded-2xl bg-[#007e00] p-5 text-white shadow-sm transition-transform hover:-translate-y-0.5"
          >
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-white" />
            <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-full border border-white/35" />
            <span className="pointer-events-none absolute right-3 bottom-3 h-5 w-5 rounded-full border border-white/35" />
            <p className="mt-5 text-xs font-semibold text-white/95">All Bookings</p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-white">
              {collectionCount.toLocaleString()}
            </p>
            <p className="mt-1 text-xs font-medium text-white/90">Total Collections</p>
          </Link>

          {/* Tile 2: Coral Accent (dark ink for crisp contrast matching template) */}
          <Link
            href="/dashboard/assets"
            className="group relative overflow-hidden rounded-2xl bg-[#ef8663] p-5 text-slate-950 shadow-sm transition-transform hover:-translate-y-0.5"
          >
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-white" />
            <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-full border border-white/50" />
            <span className="pointer-events-none absolute right-3 bottom-3 h-5 w-5 rounded-full border border-white/50" />
            <p className="mt-5 text-xs font-semibold text-slate-900">Inventory</p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-slate-950">
              {assetCount.toLocaleString()}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-900/85">Assets Registered</p>
          </Link>

          {/* Tile 3: Warm Amber Accent */}
          <Link
            href="/dashboard/collections"
            className="group relative overflow-hidden rounded-2xl bg-[#f6b868] p-5 text-slate-950 shadow-sm transition-transform hover:-translate-y-0.5"
          >
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-white" />
            <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-full border border-white/55" />
            <span className="pointer-events-none absolute right-3 bottom-3 h-5 w-5 rounded-full border border-white/55" />
            <p className="mt-5 text-xs font-semibold text-slate-900">Operations Queue</p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-slate-950">
              {pendingCollections.toLocaleString()}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-900/85">Awaiting Action</p>
          </Link>

          {/* Tile 4: Soft Indigo Accent (deepened for accessible white text contrast) */}
          <Link
            href="/dashboard/certificates"
            className="group relative overflow-hidden rounded-2xl bg-[#5b619e] p-5 text-white shadow-sm transition-transform hover:-translate-y-0.5"
          >
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-white" />
            <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-full border border-white/35" />
            <span className="pointer-events-none absolute right-3 bottom-3 h-5 w-5 rounded-full border border-white/35" />
            <p className="mt-5 text-xs font-semibold text-white/95">Compliance</p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-white">
              {issuedCertCount.toLocaleString()}
            </p>
            <p className="mt-1 text-xs font-medium text-white/90">Certificates Issued</p>
          </Link>
        </div>

        {/* Middle 2-Card Analytics Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Overall Insights Card */}
          <div className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Overall Insights</h2>
                <p className="mt-1 text-3xl font-bold text-slate-900 tabular-nums">
                  {(collectionCount + assetCount).toLocaleString()}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">6-month operational volume</p>
              </div>
              <RingGauge
                value={`${completedRate}%`}
                percentage={completedRate}
                size={84}
                strokeWidth={9}
                color="#007e00"
                trackColor="#e8eef7"
              />
            </div>

            <OverallInsightsChart data={monthlyInsights} />
          </div>

          {/* Interactive Activity Report Card */}
          <ActivityReportCard data={activityData} />
        </div>

        {/* Bottom 3-Card Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Pending Tasks */}
          <Link
            href="/dashboard/collections"
            className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60 hover:border-[#007e00]/40 transition-colors flex flex-col justify-between"
          >
            <h2 className="text-sm font-bold text-slate-900">Tasks</h2>
            <p className="my-3 text-4xl font-bold text-slate-900 tabular-nums">
              {pendingCollections}
            </p>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Pending collections</span>
              <span className="font-semibold text-[#007e00]">View</span>
            </div>
          </Link>

          {/* Card 2: Next Pickup / Deadlines */}
          <Link
            href="/dashboard/routes"
            className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60 hover:border-[#007e00]/40 transition-colors flex flex-col justify-between"
          >
            <h2 className="text-sm font-bold text-slate-900">Next Pickup</h2>
            <p className="my-3 text-4xl font-bold text-slate-900 tabular-nums">
              {nextScheduleDisplay}
            </p>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Route calendar</span>
              <span className="font-semibold text-[#007e00]">Open</span>
            </div>
          </Link>

          {/* Card 3: Upcoming / Recent List */}
          <div className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Upcoming</h2>
            {deadlineList.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No collections scheduled yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {deadlineList.map((col, idx) => (
                  <li key={col.id}>
                    <Link
                      href={`/dashboard/collections/${col.id}`}
                      className="group flex items-center justify-between gap-2 text-xs text-slate-700 hover:text-[#007e00]"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: DOT_COLORS[idx % DOT_COLORS.length] }}
                        />
                        <span className="truncate font-medium">
                          {col.customer.name} ({col.reference})
                        </span>
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-[#007e00] flex-shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT INSIGHTS RAIL */}
      <div className="xl:col-span-4 space-y-4">
        {/* Card 1: Operations Snapshot (Sales Report slot) */}
        <div className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Operations Snapshot</h2>
            <Link
              href="/dashboard/reports"
              className="text-slate-400 hover:text-[#007e00]"
              aria-label="View Reports"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          <Link
            href="/dashboard/customers"
            className="flex items-center gap-3 rounded-xl bg-[#f4f6f9] p-3 hover:bg-[#eef9ee] transition-colors"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#007e00] shadow-xs">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900 tabular-nums leading-tight">
                {customerCount.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500">Active Customers</p>
            </div>
          </Link>

          <Link
            href="/dashboard/driver"
            className="flex items-center gap-3 rounded-xl bg-[#f4f6f9] p-3 hover:bg-[#eef9ee] transition-colors"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#ef8663] shadow-xs">
              <Truck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900 tabular-nums leading-tight">
                {inTransitCount.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500">In Transit / Driver Queue</p>
            </div>
          </Link>
        </div>

        {/* Card 2: Workflow Status (Projects Status slot) */}
        <div className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60 space-y-2.5">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-sm font-bold text-slate-900">Pipeline Status</h2>
            <Link
              href="/dashboard/collections"
              className="text-slate-400 hover:text-[#007e00]"
              aria-label="View Collections"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          <Link
            href="/dashboard/collections"
            className="flex items-center justify-between gap-2 rounded-xl bg-[#f4f6f9] px-3 py-2.5 hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span className="min-w-[34px] rounded-lg bg-white px-2 py-1 text-center text-xs font-bold text-slate-800 shadow-xs tabular-nums">
                {pendingCollections}
              </span>
              <span className="text-xs font-semibold text-slate-700">Scheduled &amp; Pending</span>
            </div>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </Link>

          <Link
            href="/dashboard/driver"
            className="flex items-center justify-between gap-2 rounded-xl bg-[#eef9ee] px-3 py-2.5 ring-1 ring-[#007e00]/15 hover:bg-[#d5f0d5]/70 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span className="min-w-[34px] rounded-lg bg-white px-2 py-1 text-center text-xs font-bold text-[#007e00] shadow-xs tabular-nums">
                {inTransitCount}
              </span>
              <span className="text-xs font-semibold text-[#006600]">Active In Transit</span>
            </div>
            <ChevronRight className="h-3.5 w-3.5 text-[#007e00]" />
          </Link>

          <Link
            href="/dashboard/quotes"
            className="flex items-center justify-between gap-2 rounded-xl bg-[#f4f6f9] px-3 py-2.5 hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span className="min-w-[34px] rounded-lg bg-white px-2 py-1 text-center text-xs font-bold text-slate-800 shadow-xs tabular-nums">
                {openQuotesCount}
              </span>
              <span className="text-xs font-semibold text-slate-700">Open Commercial Quotes</span>
            </div>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </Link>
        </div>

        {/* Card 3: Compliance & Sanitisation Ring (Settings radial ring slot) */}
        <div className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60 flex flex-col items-center text-center">
          <div className="flex w-full items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">Data Compliance</h2>
            <Link
              href="/dashboard/destruction"
              className="text-xs font-semibold text-[#007e00] hover:underline"
            >
              Details
            </Link>
          </div>

          <RingGauge
            value={`${compliancePct}%`}
            percentage={compliancePct}
            size={132}
            strokeWidth={12}
            color="#007e00"
            trackColor="#eef2f6"
          />

          <p className="mt-3 text-sm font-semibold text-slate-900">Media Sanitised</p>
          <p className="text-xs text-slate-500">
            {verifiedMediaCount} of {totalMediaCount} drives verified
          </p>

          <div className="mt-4 grid grid-cols-4 gap-2 w-full">
            <div className="rounded-xl bg-[#f4f6f9] py-2 px-1">
              <p className="text-xs font-bold text-slate-900 tabular-nums">{collectionCount}</p>
              <p className="text-[11px] font-medium text-slate-600">Jobs</p>
            </div>
            <div className="rounded-xl bg-[#f4f6f9] py-2 px-1">
              <p className="text-xs font-bold text-slate-900 tabular-nums">{assetCount}</p>
              <p className="text-[11px] font-medium text-slate-600">Assets</p>
            </div>
            <div className="rounded-xl bg-[#f4f6f9] py-2 px-1">
              <p className="text-xs font-bold text-slate-900 tabular-nums">{verifiedMediaCount}</p>
              <p className="text-[11px] font-medium text-slate-600">Wiped</p>
            </div>
            <div className="rounded-xl bg-[#f4f6f9] py-2 px-1">
              <p className="text-xs font-bold text-slate-900 tabular-nums">{issuedCertCount}</p>
              <p className="text-[11px] font-medium text-slate-600">Certs</p>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Customisable My Shortcuts section below the fixed Overview rows */}
      <MyShortcutsSection
        organizationId={organizationId}
        userRole={membership.role}
        initialShortcutIds={savedShortcuts}
      />
    </div>
  );
}
