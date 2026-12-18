import { requireMember, MANAGEMENT_ROLES } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { RebatesClient } from "./components/rebates-client";

export default async function RebatesPage() {
  const { organizationId, membership } = await requireMember();
  const canManage = MANAGEMENT_ROLES.includes(membership.role);

  const [rebates, customers] = await Promise.all([
    prisma.customerRebate.findMany({
      where: { organizationId },
      include: {
        customer: { select: { id: true, name: true, reference: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customer.findMany({
      where: { organizationId, status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        reference: true,
        tier: { select: { rebatePercentage: true } },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <RebatesClient
      rebates={rebates.map((r) => ({
        id: r.id,
        reference: r.reference,
        status: r.status,
        periodStart: r.periodStart.toISOString(),
        periodEnd: r.periodEnd.toISOString(),
        assetCount: r.assetCount,
        totalAssetValue: r.totalAssetValue,
        rebatePercentage: Number(r.rebatePercentage),
        calculatedAmount: r.calculatedAmount,
        adjustments: r.adjustments,
        finalAmount: r.finalAmount,
        currency: r.currency,
        approvedByName: r.approvedByName,
        approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
        paidAt: r.paidAt ? r.paidAt.toISOString() : null,
        paymentMethod: r.paymentMethod,
        paymentReference: r.paymentReference,
        notes: r.notes,
        customer: r.customer,
      }))}
      customers={customers.map((c) => ({
        id: c.id,
        name: c.name,
        reference: c.reference,
        defaultRebatePct: c.tier?.rebatePercentage ? Number(c.tier.rebatePercentage) : 20,
      }))}
      canManage={canManage}
    />
  );
}
