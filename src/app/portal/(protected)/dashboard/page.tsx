import Link from "next/link";
import {
  Bell,
  Box,
  Calendar,
  CheckCircle2,
  FileCheck,
  HelpCircle,
  MapPin,
  PackageCheck,
  Truck,
  ArrowRight,
  Wallet,
  Tag,
} from "lucide-react";
import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

import { ReferralHeroBanner } from "../components/referral-hero-banner";
import { KPICard } from "../components/kpi-card";
import { RecentCertificates, RecentCollections } from "../components/recent-activity";
import { AssetLifecycle, MediaProgress } from "../components/dashboard-insights";
import { RegionalRouteCalendar } from "../components/regional-route-calendar";
import { WasteStatsChart } from "../components/waste-stats-chart";

export default async function PortalDashboard() {
  const ctx = await requireCustomerAccess();
  const session = await auth();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const siteFilter = ctx.authorizedSiteIds
    ? { id: { in: ctx.authorizedSiteIds } }
    : {};

  const user = session?.user?.id
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { name: true },
      })
    : null;

  const [
    totalAssets,
    assetsByStatus,
    assetsByCategory,
    mediaStats,
    certificateStats,
    recentCollections,
    recentCertificates,
    upcomingCollections,
    activeCollections,
    totalCollections,
    unreadNotifications,
    customerSites,
    nextCollection,
    zones,
    routeDates,
    rebateSummary,
  ] = await Promise.all([
    prisma.asset.count({
      where: { organizationId: ctx.organizationId, customerId: ctx.customerId },
    }),
    prisma.asset.groupBy({
      by: ["status"],
      where: { organizationId: ctx.organizationId, customerId: ctx.customerId },
      _count: true,
    }),
    prisma.asset.groupBy({
      by: ["category"],
      where: { organizationId: ctx.organizationId, customerId: ctx.customerId },
      _count: true,
      orderBy: { _count: { category: "desc" } },
    }),
    prisma.storageMedia.groupBy({
      by: ["sanitisationStatus"],
      where: {
        organizationId: ctx.organizationId,
        asset: { customerId: ctx.customerId },
      },
      _count: true,
    }),
    prisma.certificate.groupBy({
      by: ["status"],
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
      },
      _count: true,
    }),
    prisma.collection.findMany({
      where: {
        customerId: ctx.customerId,
        organizationId: ctx.organizationId,
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        reference: true,
        status: true,
        scheduledDate: true,
        _count: { select: { assets: true } },
        statusHistory: {
          select: { id: true, toStatus: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 3,
        },
      },
    }),
    prisma.certificate.findMany({
      where: {
        customerId: ctx.customerId,
        organizationId: ctx.organizationId,
        status: "ISSUED",
      },
      orderBy: { issueDate: "desc" },
      take: 3,
      select: {
        id: true,
        certificateNumber: true,
        certificateType: true,
        issueDate: true,
        totalMediaCount: true,
      },
    }),
    prisma.collection.count({
      where: {
        customerId: ctx.customerId,
        organizationId: ctx.organizationId,
        status: { in: ["SCHEDULED", "APPROVED", "CONFIRMED", "ASSIGNED"] },
        scheduledDate: { gte: today },
      },
    }),
    prisma.collection.count({
      where: {
        customerId: ctx.customerId,
        organizationId: ctx.organizationId,
        status: { in: ["IN_TRANSIT", "COLLECTED", "RECEIVED"] },
      },
    }),
    prisma.collection.count({
      where: { customerId: ctx.customerId, organizationId: ctx.organizationId },
    }),
    prisma.notification.count({
      where: {
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        isRead: false,
      },
    }),
    prisma.site.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        isActive: true,
        ...siteFilter,
      },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      take: 5,
      select: {
        id: true,
        name: true,
        postcode: true,
        isDefault: true,
      },
    }),
    prisma.collection.findFirst({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        status: { in: ["SCHEDULED", "APPROVED", "CONFIRMED", "ASSIGNED", "IN_TRANSIT"] },
        scheduledDate: { gte: today },
      },
      orderBy: { scheduledDate: "asc" },
      select: {
        id: true,
        reference: true,
        scheduledDate: true,
        status: true,
        site: { select: { name: true } },
      },
    }),
    prisma.collectionZone.findMany({
      where: { organizationId: ctx.organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, postcodePrefixes: true },
    }),
    prisma.routeDate.findMany({
      where: {
        organizationId: ctx.organizationId,
        serviceDate: { gte: startOfMonth },
      },
      include: {
        zone: { select: { name: true } },
        _count: {
          select: { collections: { where: { status: { not: "CANCELLED" } } } },
        },
      },
      orderBy: { serviceDate: "asc" },
    }),
    prisma.customerRebate.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        status: { in: ["REBATE_APPROVED", "REBATE_PAID"] },
      },
      select: { status: true, finalAmount: true },
    }),
  ]);

  const statusMap: Record<string, number> = {};
  for (const item of assetsByStatus) {
    statusMap[item.status] = item._count;
  }

  const mediaMap: Record<string, number> = {};
  for (const item of mediaStats) {
    mediaMap[item.sanitisationStatus] = item._count;
  }

  const certMap: Record<string, number> = {};
  for (const item of certificateStats) {
    certMap[item.status] = item._count;
  }

  const assetsProcessed =
    (statusMap["READY"] || 0) +
    (statusMap["RELEASED"] || 0) +
    (statusMap["RECYCLED"] || 0) +
    (statusMap["SOLD"] || 0) +
    (statusMap["DESTROYED"] || 0);

  const mediaSanitised =
    (mediaMap["VERIFIED"] || 0) +
    (mediaMap["DESTROYED"] || 0) +
    (mediaMap["ERASURE_PASSED"] || 0);

  const totalMedia = Object.values(mediaMap).reduce((a, b) => a + b, 0);

  const totalEarnedPence = rebateSummary.reduce((sum, r) => sum + r.finalAmount, 0);
  const availablePayoutPence = rebateSummary
    .filter((r) => r.status === "REBATE_APPROVED")
    .reduce((sum, r) => sum + r.finalAmount, 0);

  const serializedRoutes = routeDates.map((r) => ({
    id: r.id,
    zoneId: r.zoneId,
    zoneName: r.zone.name,
    serviceDate: r.serviceDate.toISOString().slice(0, 10),
    capacity: r.capacity,
    bookedCount: r._count.collections,
    isOpen: r.isOpen,
  }));

  return (
    <div className="space-y-6">
      {/* Dismissible Hero + Refer a Friend Banner */}
      <ReferralHeroBanner
        customerName={ctx.customerAccess.customer.name}
        userName={user?.name || undefined}
      />

      {/* Quick Overview Row (Notifications, Your Sites, Next Collection) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Notifications Overview */}
        <Link
          href="/portal/notifications"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Quick Overview</h2>
            <Bell className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700 font-bold text-lg">
              {unreadNotifications}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 group-hover:text-teal-700">
                {unreadNotifications} unread notification{unreadNotifications === 1 ? "" : "s"}
              </p>
              <p className="text-xs text-slate-500">
                {activeCollections} active collection{activeCollections === 1 ? "" : "s"} in progress
              </p>
            </div>
          </div>
        </Link>

        {/* Your Sites */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Your Sites</h2>
            <Link
              href="/portal/sites"
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Manage Sites
            </Link>
          </div>
          {customerSites.length === 0 ? (
            <p className="text-xs text-slate-500">
              No business sites added yet.{" "}
              <Link href="/portal/sites/new" className="text-teal-700 font-medium hover:underline">
                Add your first site
              </Link>
            </p>
          ) : (
            <div className="space-y-1.5">
              {customerSites.slice(0, 3).map((site) => (
                <Link
                  key={site.id}
                  href={`/portal/sites/${site.id}`}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs hover:bg-teal-50/70 transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-800 truncate">
                    <MapPin className="h-3.5 w-3.5 text-teal-600 flex-shrink-0" />
                    <span className="truncate">{site.name}</span>
                  </span>
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 flex-shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Next Collection */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Next Collection</h2>
            <Calendar className="h-4 w-4 text-teal-600" />
          </div>
          {nextCollection && nextCollection.scheduledDate ? (
            <div className="mt-3">
              <p className="text-base font-bold text-slate-900">
                {nextCollection.scheduledDate.toLocaleDateString("en-GB", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                <span className="font-mono">{nextCollection.reference}</span>
                {nextCollection.site ? ` • ${nextCollection.site.name}` : ""}
              </p>
              <Link
                href={`/portal/collections/${nextCollection.id}`}
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
              >
                Track progress <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-xs text-slate-500">No upcoming scheduled collections.</p>
              <Link
                href="/portal/book"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <Truck className="h-3.5 w-3.5" />
                Book Collection
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Sell Equipment & Earnings Highlight */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white flex-shrink-0">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
              Sell Retired Equipment &amp; Earn
            </p>
            <p className="text-base font-bold text-slate-900">
              £{(totalEarnedPence / 100).toFixed(2)} earned to date
              {availablePayoutPence > 0 && (
                <span className="ml-2 text-xs font-semibold text-emerald-700">
                  (£{(availablePayoutPence / 100).toFixed(2)} ready for payout)
                </span>
              )}
            </p>
            <p className="text-xs text-slate-600">
              Submit working laptops, servers, or phones for a free buyback valuation and track your resale rebates.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/portal/funds"
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Tag className="h-3.5 w-3.5" />
            Sell Equipment
          </Link>
          <Link
            href="/portal/rebates"
            className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            Rebates
          </Link>
        </div>
      </div>

      {/* Action Cards (2x2) + Interactive Regional Route Calendar */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Your Equipment & Compliance Docs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">Your Equipment</h3>
                <FileCheck className="h-5 w-5 text-teal-600" />
              </div>
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                View all your compliance documents including Waste Transfer Notes, Stock Reports and Destruction Notices.
              </p>
            </div>
            <Link
              href="/portal/documents"
              className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              View Documents
            </Link>
          </div>

          {/* Request a Delivery */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">Request a Delivery</h3>
                <Box className="h-5 w-5 text-teal-600" />
              </div>
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                Request a lockable roll cage, WEEE bin, or secure media console delivered to your business location.
              </p>
            </div>
            <Link
              href="/portal/delivery"
              className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Request Delivery
            </Link>
          </div>

          {/* Request a Dispatch */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">Request a Dispatch</h3>
                <PackageCheck className="h-5 w-5 text-teal-600" />
              </div>
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                Schedule a courier or pallet delivery of goods sent from your site to arrive at our recycling facility.
              </p>
            </div>
            <Link
              href="/portal/dispatch"
              className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Request Dispatch
            </Link>
          </div>

          {/* FAQs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">FAQs &amp; Support</h3>
                <HelpCircle className="h-5 w-5 text-teal-600" />
              </div>
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                Browse Frequently Asked Questions or start a conversation with our operations team anytime.
              </p>
            </div>
            <Link
              href="/portal/help"
              className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              View Questions
            </Link>
          </div>
        </div>

        <div className="xl:col-span-7">
          <RegionalRouteCalendar zones={zones} routeDates={serializedRoutes} compact />
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard
          title="Total Assets"
          value={totalAssets}
          subtitle={`${assetsProcessed} processed`}
          iconName="package"
          iconColor="text-primary-teal"
          iconBgColor="bg-primary-teal/10"
          href="/portal/assets"
        />
        <KPICard
          title="Media Sanitised"
          value={mediaSanitised}
          subtitle={totalMedia > 0 ? `${Math.round((mediaSanitised / totalMedia) * 100)}% of ${totalMedia} drives` : "No media recorded"}
          iconName="shield"
          iconColor="text-eco-green"
          iconBgColor="bg-emerald-100"
        />
        <KPICard
          title="Certificates Issued"
          value={certMap["ISSUED"] || 0}
          subtitle="Downloadable PDFs"
          iconName="award"
          iconColor="text-amber-600"
          iconBgColor="bg-amber-100"
          href="/portal/certificates"
        />
        <KPICard
          title="All Collections"
          value={totalCollections}
          subtitle={`${upcomingCollections} upcoming • ${activeCollections} active`}
          iconName="truck"
          iconColor="text-indigo-600"
          iconBgColor="bg-indigo-100"
          href="/portal/collections"
        />
      </div>

      {/* Waste Statistics & Activity Insights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <WasteStatsChart
            data={assetsByCategory.map((c) => ({
              category: c.category,
              count: c._count,
            }))}
          />
        </div>
        <div className="lg:col-span-6">
          <AssetLifecycle
            statuses={assetsByStatus.map((item) => ({
              status: item.status,
              count: item._count,
            }))}
          />
        </div>
        <div className="lg:col-span-5">
          <MediaProgress completed={mediaSanitised} total={totalMedia} />
        </div>
        <div className="lg:col-span-7">
          <RecentCollections collections={recentCollections} />
        </div>
        <div className="lg:col-span-12">
          <RecentCertificates certificates={recentCertificates} />
        </div>
      </div>
    </div>
  );
}
