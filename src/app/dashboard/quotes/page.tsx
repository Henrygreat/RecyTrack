import { requireMember, MANAGEMENT_ROLES } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { QuotesClient } from "./components/quotes-client";

export default async function QuotesPage() {
  const { organizationId, membership } = await requireMember();
  const canManage = MANAGEMENT_ROLES.includes(membership.role);

  const [quotes, customers, collections] = await Promise.all([
    prisma.quote.findMany({
      where: { organizationId },
      include: {
        customer: { select: { id: true, name: true, reference: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customer.findMany({
      where: { organizationId, status: "ACTIVE" },
      select: { id: true, name: true, reference: true },
      orderBy: { name: "asc" },
    }),
    prisma.collection.findMany({
      where: {
        organizationId,
        status: { notIn: ["CANCELLED", "COMPLETED"] },
      },
      select: {
        id: true,
        reference: true,
        customerId: true,
        customer: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const serializedQuotes = quotes.map((q) => ({
    id: q.id,
    reference: q.reference,
    status: q.status,
    issueDate: q.issueDate.toISOString(),
    validUntil: q.validUntil.toISOString(),
    subtotal: q.subtotal,
    taxAmount: q.taxAmount,
    totalAmount: q.totalAmount,
    currency: q.currency,
    description: q.description,
    paymentTerms: q.paymentTerms,
    collectionId: q.collectionId,
    acceptedByName: q.acceptedByName,
    respondedAt: q.respondedAt ? q.respondedAt.toISOString() : null,
    createdByName: q.createdByName,
    customer: q.customer,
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
  }));

  return (
    <QuotesClient
      quotes={serializedQuotes}
      customers={customers}
      collections={collections.map((c) => ({
        id: c.id,
        reference: c.reference,
        customerId: c.customerId,
        customerName: c.customer.name,
      }))}
      canManage={canManage}
    />
  );
}
