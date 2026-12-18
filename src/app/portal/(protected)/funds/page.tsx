import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { FundsClient } from "./funds-client";

export default async function PortalFundsPage() {
  const ctx = await requireCustomerAccess();

  const siteFilter = ctx.authorizedSiteIds
    ? { id: { in: ctx.authorizedSiteIds } }
    : {};

  const [customer, sites, rebates, assetRevenues, buybackRequests] = await Promise.all([
    prisma.customer.findUnique({
      where: { id: ctx.customerId },
      select: {
        tier: { select: { name: true, rebatePercentage: true } },
        contracts: {
          where: { status: "CONTRACT_ACTIVE", rebateEnabled: true },
          orderBy: { startDate: "desc" },
          take: 1,
          select: { reference: true, rebatePercentage: true },
        },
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
      select: { id: true, name: true, postcode: true },
    }),
    prisma.customerRebate.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        reference: true,
        status: true,
        finalAmount: true,
        periodStart: true,
        periodEnd: true,
        paidAt: true,
      },
    }),
    prisma.assetRevenue.findMany({
      where: {
        organizationId: ctx.organizationId,
        asset: { customerId: ctx.customerId },
      },
      orderBy: { realizedAt: "desc" },
      take: 100,
      include: {
        asset: {
          select: {
            id: true,
            assetTag: true,
            category: true,
            manufacturer: true,
            model: true,
          },
        },
      },
    }),
    prisma.collection.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        equipmentCategories: { has: "Buyback / Sell Equipment" },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        reference: true,
        status: true,
        itemEstimate: true,
        estimatedAssetValue: true,
        specialHandling: true,
        customerInstructions: true,
        proofPhotos: true,
        createdAt: true,
        site: { select: { name: true } },
      },
    }),
  ]);

  const activeContractPct = customer?.contracts[0]?.rebatePercentage
    ? Number(customer.contracts[0].rebatePercentage)
    : null;
  const tierPct = customer?.tier?.rebatePercentage
    ? Number(customer.tier.rebatePercentage)
    : null;
  const effectiveRebatePct = activeContractPct ?? tierPct ?? 20;

  const approvedBalance = rebates
    .filter((r) => r.status === "REBATE_APPROVED")
    .reduce((sum, r) => sum + r.finalAmount, 0);

  const paidTotal = rebates
    .filter((r) => r.status === "REBATE_PAID")
    .reduce((sum, r) => sum + r.finalAmount, 0);

  const pendingRebates = rebates
    .filter((r) => r.status === "REBATE_CALCULATED" || r.status === "REBATE_PENDING_APPROVAL")
    .reduce((sum, r) => sum + r.finalAmount, 0);

  const serializedRevenues = assetRevenues.map((rev) => {
    const sharePct = rev.rebatePercentage ? Number(rev.rebatePercentage) : effectiveRebatePct;
    const customerEarned =
      rev.rebateAmount !== null
        ? rev.rebateAmount
        : rev.rebateApplicable
        ? Math.round(rev.netAmount * (sharePct / 100))
        : 0;

    return {
      id: rev.id,
      assetId: rev.asset.id,
      assetTag: rev.asset.assetTag,
      deviceName:
        [rev.asset.manufacturer, rev.asset.model].filter(Boolean).join(" ") ||
        rev.asset.category.replace(/_/g, " "),
      category: rev.asset.category,
      revenueCategory: rev.revenueCategory,
      netResaleAmount: rev.netAmount,
      rebateApplicable: rev.rebateApplicable,
      sharePct,
      customerEarned,
      rebatePaid: rev.rebatePaid,
      realizedAt: rev.realizedAt.toISOString(),
    };
  });

  return (
    <FundsClient
      effectiveRebatePct={effectiveRebatePct}
      approvedBalance={approvedBalance}
      paidTotal={paidTotal}
      pendingRebates={pendingRebates}
      sites={sites}
      resoldAssets={serializedRevenues}
      buybackRequests={buybackRequests.map((b) => ({
        id: b.id,
        reference: b.reference,
        status: b.status,
        itemEstimate: b.itemEstimate,
        estimatedAssetValue: b.estimatedAssetValue,
        summary: b.specialHandling || `${b.itemEstimate} units`,
        details: b.customerInstructions,
        photos: b.proofPhotos,
        siteName: b.site?.name || "Site",
        createdAt: b.createdAt.toISOString(),
      }))}
    />
  );
}
