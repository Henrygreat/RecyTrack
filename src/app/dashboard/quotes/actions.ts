"use server";

import { prisma } from "@/lib/prisma";
import { requireMember, MANAGEMENT_ROLES } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { QuoteStatus, ServiceType } from "@prisma/client";

const SERVICE_TYPES = [
  "COLLECTION",
  "TRANSPORT_SCHEDULED",
  "TRANSPORT_DEDICATED",
  "TRANSPORT_URGENT",
  "DATA_ERASURE_STANDARD",
  "DATA_ERASURE_CERTIFIED",
  "PHYSICAL_DESTRUCTION",
  "INSPECTION",
  "STORAGE",
  "REMARKETING",
  "RECYCLING",
  "DOCUMENTATION",
] as const;

const quoteItemInputSchema = z.object({
  serviceType: z.enum(SERVICE_TYPES),
  description: z.string().trim().min(1, "Item description is required").max(250),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
  unit: z.string().trim().max(40).optional(),
  unitPricePounds: z.coerce.number().min(0, "Unit price cannot be negative"),
  taxRate: z.coerce.number().min(0).max(100).default(20),
});

const createQuoteSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  collectionId: z.string().optional(),
  validDays: z.coerce.number().int().min(1).max(365).default(30),
  description: z.string().trim().max(500).optional(),
  paymentTerms: z.string().trim().max(120).optional(),
  termsAndConditions: z.string().trim().max(2000).optional(),
  items: z.array(quoteItemInputSchema).min(1, "Add at least one line item"),
});

export interface QuoteActionResult {
  success?: boolean;
  error?: string;
  quoteId?: string;
}

async function generateQuoteReference(organizationId: string): Promise<string> {
  const count = await prisma.quote.count({ where: { organizationId } });
  const nextNumber = count + 1;
  const candidate = `QUO-${String(nextNumber).padStart(4, "0")}`;

  const exists = await prisma.quote.findFirst({
    where: { organizationId, reference: candidate },
    select: { id: true },
  });

  if (!exists) return candidate;
  return `QUO-${String(nextNumber).padStart(4, "0")}-${Date.now().toString().slice(-4)}`;
}

export async function createQuote(input: {
  customerId: string;
  collectionId?: string;
  validDays?: number;
  description?: string;
  paymentTerms?: string;
  termsAndConditions?: string;
  items: Array<{
    serviceType: ServiceType;
    description: string;
    quantity: number;
    unit?: string;
    unitPricePounds: number;
    taxRate: number;
  }>;
}): Promise<QuoteActionResult> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const parsed = createQuoteSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid quote data" };
    }

    const data = parsed.data;

    const [customer, user, activeContract] = await Promise.all([
      prisma.customer.findFirst({
        where: { id: data.customerId, organizationId },
        select: { id: true, name: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
      prisma.customerContract.findFirst({
        where: {
          organizationId,
          customerId: data.customerId,
          status: "CONTRACT_ACTIVE",
        },
        select: { id: true },
        orderBy: { startDate: "desc" },
      }),
    ]);

    if (!customer) {
      return { error: "Customer not found" };
    }

    if (data.collectionId) {
      const collection = await prisma.collection.findFirst({
        where: {
          id: data.collectionId,
          organizationId,
          customerId: data.customerId,
        },
        select: { id: true },
      });
      if (!collection) {
        return { error: "Selected collection does not belong to this customer" };
      }
    }

    const preparedItems = data.items.map((item, idx) => {
      const unitPrice = Math.round(item.unitPricePounds * 100);
      const lineTotal = unitPrice * item.quantity;
      const taxAmount = Math.round(lineTotal * (item.taxRate / 100));
      return {
        serviceType: item.serviceType as ServiceType,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit || null,
        unitPrice,
        lineTotal,
        taxRate: item.taxRate,
        taxAmount,
        sortOrder: idx,
      };
    });

    const subtotal = preparedItems.reduce((sum, i) => sum + i.lineTotal, 0);
    const taxAmount = preparedItems.reduce((sum, i) => sum + i.taxAmount, 0);
    const totalAmount = subtotal + taxAmount;

    const reference = await generateQuoteReference(organizationId);
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + data.validDays);

    const quote = await prisma.$transaction(async (tx) => {
      const created = await tx.quote.create({
        data: {
          organizationId,
          customerId: data.customerId,
          contractId: activeContract?.id || null,
          collectionId: data.collectionId || null,
          reference,
          status: "QUOTE_DRAFT",
          validUntil,
          subtotal,
          taxAmount,
          totalAmount,
          currency: "GBP",
          description: data.description || null,
          paymentTerms: data.paymentTerms || "NET 30",
          termsAndConditions: data.termsAndConditions || null,
          createdByUserId: userId,
          createdByName: user?.name || user?.email || null,
          items: {
            create: preparedItems,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "QUOTE_CREATED",
          entityType: "Quote",
          entityId: created.id,
          details: {
            reference,
            customerId: data.customerId,
            totalAmount,
            itemCount: preparedItems.length,
          },
        },
      });

      return created;
    });

    revalidatePath("/dashboard/quotes");
    if (data.collectionId) {
      revalidatePath(`/dashboard/collections/${data.collectionId}`);
    }

    return { success: true, quoteId: quote.id };
  } catch (error) {
    console.error("Create quote error:", error);
    return { error: "Failed to create quote" };
  }
}

export async function updateQuoteStatus(input: {
  quoteId: string;
  status: QuoteStatus;
  acceptedByName?: string;
  acceptedByEmail?: string;
  responseNotes?: string;
}): Promise<QuoteActionResult> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const quote = await prisma.quote.findFirst({
      where: { id: input.quoteId, organizationId },
      include: { items: true },
    });

    if (!quote) {
      return { error: "Quote not found" };
    }

    const isCustomerResponse =
      input.status === "QUOTE_ACCEPTED" || input.status === "QUOTE_REJECTED";

    await prisma.$transaction(async (tx) => {
      await tx.quote.update({
        where: { id: quote.id },
        data: {
          status: input.status,
          ...(isCustomerResponse
            ? {
                respondedAt: new Date(),
                acceptedByName: input.acceptedByName?.trim() || null,
                acceptedByEmail: input.acceptedByEmail?.trim() || null,
                responseNotes: input.responseNotes?.trim() || null,
              }
            : {}),
        },
      });

      // When a quote linked to a collection is accepted, sync the collection's commercial totals
      if (input.status === "QUOTE_ACCEPTED" && quote.collectionId) {
        await tx.collection.update({
          where: { id: quote.collectionId },
          data: {
            quotationId: quote.id,
            commercialType: "COMMERCIAL_QUOTED",
            chargeableStatus: "CHARGEABLE_QUOTED",
            subtotalCharges: quote.subtotal,
            taxAmount: quote.taxAmount,
            totalCharge: quote.totalAmount,
            isFreeCollection: quote.totalAmount === 0,
            invoiceRequired: quote.totalAmount > 0,
            chargesAcceptedAt: new Date(),
            chargesAcceptedBy: input.acceptedByName?.trim() || "Quote Accepted",
            chargesAcceptedMethod: "quote",
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "QUOTE_STATUS_UPDATED",
          entityType: "Quote",
          entityId: quote.id,
          details: {
            reference: quote.reference,
            fromStatus: quote.status,
            toStatus: input.status,
          },
        },
      });
    });

    revalidatePath("/dashboard/quotes");
    if (quote.collectionId) {
      revalidatePath(`/dashboard/collections/${quote.collectionId}`);
    }

    return { success: true, quoteId: quote.id };
  } catch (error) {
    console.error("Update quote status error:", error);
    return { error: "Failed to update quote status" };
  }
}

export async function deleteDraftQuote(quoteId: string): Promise<QuoteActionResult> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const quote = await prisma.quote.findFirst({
      where: { id: quoteId, organizationId },
      select: { id: true, status: true, reference: true },
    });

    if (!quote) {
      return { error: "Quote not found" };
    }

    if (quote.status !== "QUOTE_DRAFT") {
      return { error: "Only draft quotes can be deleted" };
    }

    await prisma.$transaction(async (tx) => {
      await tx.quote.delete({ where: { id: quote.id } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "QUOTE_DELETED",
          entityType: "Quote",
          entityId: quote.id,
          details: { reference: quote.reference },
        },
      });
    });

    revalidatePath("/dashboard/quotes");
    return { success: true };
  } catch (error) {
    console.error("Delete quote error:", error);
    return { error: "Failed to delete quote" };
  }
}
