import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { DeliveryRequestClient } from "./delivery-request-client";

export default async function PortalDeliveryPage() {
  const ctx = await requireCustomerAccess();

  const siteFilter = ctx.authorizedSiteIds
    ? { id: { in: ctx.authorizedSiteIds } }
    : {};

  const [sites, recentDeliveries] = await Promise.all([
    prisma.site.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        isActive: true,
        ...siteFilter,
      },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        address: true,
        postcode: true,
        contactName: true,
        contactPhone: true,
      },
    }),
    prisma.collection.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        equipmentCategories: { has: "Cage/Bin Delivery" },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        reference: true,
        status: true,
        requestedDate: true,
        specialHandling: true,
        itemEstimate: true,
        createdAt: true,
        site: { select: { name: true } },
      },
    }),
  ]);

  return (
    <DeliveryRequestClient
      sites={sites}
      recentDeliveries={recentDeliveries.map((d) => ({
        id: d.id,
        reference: d.reference,
        status: d.status,
        requestedDate: d.requestedDate ? d.requestedDate.toISOString() : null,
        summary: d.specialHandling || `${d.itemEstimate} container(s)`,
        siteName: d.site?.name || "Site",
        createdAt: d.createdAt.toISOString(),
      }))}
    />
  );
}
