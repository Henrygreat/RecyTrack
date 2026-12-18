import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { PortalRebatesClient } from "./rebates-client";

export default async function PortalRebatesPage() {
  const ctx = await requireCustomerAccess();

  const rebates = await prisma.customerRebate.findMany({
    where: {
      organizationId: ctx.organizationId,
      customerId: ctx.customerId,
    },
    orderBy: { periodEnd: "desc" },
  });

  return (
    <PortalRebatesClient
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
        paidAt: r.paidAt ? r.paidAt.toISOString() : null,
        paymentMethod: r.paymentMethod,
        paymentReference: r.paymentReference,
        notes: r.notes,
      }))}
    />
  );
}
