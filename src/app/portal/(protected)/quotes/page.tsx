import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { PortalQuotesClient } from "./quotes-client";

export default async function PortalQuotesPage() {
  const ctx = await requireCustomerAccess();

  const quotes = await prisma.quote.findMany({
    where: {
      organizationId: ctx.organizationId,
      customerId: ctx.customerId,
      status: { not: "QUOTE_DRAFT" },
    },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
    },
    orderBy: { issueDate: "desc" },
  });

  return (
    <PortalQuotesClient
      quotes={quotes.map((q) => ({
        id: q.id,
        reference: q.reference,
        status: q.status,
        issueDate: q.issueDate.toISOString(),
        validUntil: q.validUntil.toISOString(),
        subtotal: q.subtotal,
        taxAmount: q.taxAmount,
        totalAmount: q.totalAmount,
        description: q.description,
        paymentTerms: q.paymentTerms,
        collectionId: q.collectionId,
        acceptedByName: q.acceptedByName,
        respondedAt: q.respondedAt ? q.respondedAt.toISOString() : null,
        items: q.items.map((item) => ({
          id: item.id,
          serviceType: item.serviceType,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          taxRate: Number(item.taxRate),
          taxAmount: item.taxAmount,
        })),
      }))}
    />
  );
}
