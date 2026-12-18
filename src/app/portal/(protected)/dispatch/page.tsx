import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { DispatchRequestClient } from "./dispatch-request-client";

export default async function PortalDispatchPage() {
  const ctx = await requireCustomerAccess();

  const siteFilter = ctx.authorizedSiteIds
    ? { id: { in: ctx.authorizedSiteIds } }
    : {};

  const [sites, org, recentDispatches] = await Promise.all([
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
      },
    }),
    prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: {
        name: true,
        tradingName: true,
        operationalAddress: true,
        registeredAddress: true,
      },
    }),
    prisma.collection.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        equipmentCategories: { has: "Customer Dispatch" },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        reference: true,
        status: true,
        requestedDate: true,
        vehicleReg: true,
        specialHandling: true,
        itemEstimate: true,
        site: { select: { name: true } },
      },
    }),
  ]);

  return (
    <DispatchRequestClient
      sites={sites}
      facilityName={org?.tradingName || org?.name || "Recycling Facility"}
      facilityAddress={
        org?.operationalAddress ||
        org?.registeredAddress ||
        "Contact operations for receiving bay address"
      }
      recentDispatches={recentDispatches.map((d) => ({
        id: d.id,
        reference: d.reference,
        status: d.status,
        expectedDate: d.requestedDate ? d.requestedDate.toISOString() : null,
        courier: d.vehicleReg || "Courier",
        summary: d.specialHandling || `${d.itemEstimate} items`,
        siteName: d.site?.name || "Site",
      }))}
    />
  );
}
