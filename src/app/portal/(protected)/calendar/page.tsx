import Link from "next/link";
import { Truck } from "lucide-react";
import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { RegionalRouteCalendar } from "../components/regional-route-calendar";

export default async function PortalCalendarPage() {
  const ctx = await requireCustomerAccess();

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [zones, routeDates] = await Promise.all([
    prisma.collectionZone.findMany({
      where: { organizationId: ctx.organizationId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        postcodePrefixes: true,
      },
    }),
    prisma.routeDate.findMany({
      where: {
        organizationId: ctx.organizationId,
        serviceDate: { gte: startOfMonth },
      },
      include: {
        zone: { select: { name: true } },
        _count: {
          select: {
            collections: { where: { status: { not: "CANCELLED" } } },
          },
        },
      },
      orderBy: { serviceDate: "asc" },
    }),
  ]);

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Route Calendar</h1>
          <p className="text-sm text-slate-500 mt-1">
            Filter scheduled collection runs by region and reserve an open slot for your site.
          </p>
        </div>
        <Link
          href="/portal/book"
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <Truck className="h-4 w-4" />
          Book a Collection
        </Link>
      </div>

      <RegionalRouteCalendar zones={zones} routeDates={serializedRoutes} />
    </div>
  );
}
