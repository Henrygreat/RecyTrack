"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canAccessSite, requireCustomerAccess } from "@/lib/portal-access";
import { generateCollectionReference, recordStatusChange } from "@/lib/collections";
import type { Role } from "@prisma/client";

async function notifyCommercialStaff(params: {
  organizationId: string;
  roles: Role[];
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}) {
  const members = await prisma.membership.findMany({
    where: {
      organizationId: params.organizationId,
      isActive: true,
      role: { in: params.roles },
    },
    select: { userId: true },
  });

  if (members.length === 0) return;

  await prisma.notification.createMany({
    data: members.map((m) => ({
      organizationId: params.organizationId,
      userId: m.userId,
      type: "CUSTOMER_REQUEST",
      title: params.title,
      message: params.message,
      entityType: params.entityType || null,
      entityId: params.entityId || null,
      actionUrl: params.actionUrl || null,
      metadata: (params.metadata as object) || undefined,
    })),
  });
}

// ============================================
// SUBMIT EQUIPMENT FOR BUYBACK / SELL VALUATION
// ============================================

const buybackItemSchema = z.object({
  category: z.string().trim().min(1, "Category is required").max(60),
  makeModel: z.string().trim().min(1, "Make & model is required").max(140),
  specs: z.string().trim().max(160).optional(),
  condition: z.enum(["EXCELLENT", "GOOD", "FAIR", "FAULTY_PARTS"]).default("GOOD"),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(5000),
});

const IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

const buybackRequestSchema = z.object({
  siteId: z.string().min(1, "Please select a site"),
  payoutPreference: z.enum(["BACS_PAYOUT", "ACCOUNT_CREDIT"]).default("BACS_PAYOUT"),
  expectedValuePounds: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z.array(buybackItemSchema).min(1, "Add at least one equipment item to sell"),
  photos: z
    .array(
      z
        .string()
        .regex(IMAGE_DATA_URL_REGEX, "Invalid image format (JPEG, PNG, or WebP only)")
        .max(1_200_000, "Each photo must be under 1.2 MB")
    )
    .max(6, "Maximum 6 equipment photos allowed")
    .default([]),
});

export async function submitBuybackRequest(input: {
  siteId: string;
  payoutPreference: "BACS_PAYOUT" | "ACCOUNT_CREDIT";
  expectedValuePounds?: number;
  notes?: string;
  items: Array<{
    category: string;
    makeModel: string;
    specs?: string;
    condition: "EXCELLENT" | "GOOD" | "FAIR" | "FAULTY_PARTS";
    quantity: number;
  }>;
  photos?: string[];
}): Promise<{ success?: boolean; error?: string; reference?: string }> {
  try {
    const ctx = await requireCustomerAccess();
    const parsed = buybackRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Please check your equipment list" };
    }

    const data = parsed.data;
    if (!canAccessSite(ctx, data.siteId)) {
      return { error: "You do not have access to this site" };
    }

    const [site, user] = await Promise.all([
      prisma.site.findFirst({
        where: {
          id: data.siteId,
          customerId: ctx.customerId,
          organizationId: ctx.organizationId,
          isActive: true,
        },
      }),
      prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { name: true, email: true },
      }),
    ]);

    if (!site) return { error: "Selected site not found or inactive" };

    const totalUnits = data.items.reduce((sum, i) => sum + i.quantity, 0);
    const categories = Array.from(new Set(data.items.map((i) => i.category)));
    const itemLines = data.items
      .map(
        (i) =>
          `${i.quantity}× ${i.makeModel} (${i.category}, ${i.condition.replace("_", "/")}${
            i.specs ? ` — ${i.specs}` : ""
          })`
      )
      .join("; ");

    const payoutLabel =
      data.payoutPreference === "BACS_PAYOUT"
        ? "Bank Transfer (BACS)"
        : "Account Credit Offset";

    const reference = await generateCollectionReference(ctx.organizationId);
    const estimatedAssetValue =
      data.expectedValuePounds && data.expectedValuePounds > 0
        ? Math.round(data.expectedValuePounds * 100)
        : null;

    const created = await prisma.$transaction(async (tx) => {
      const col = await tx.collection.create({
        data: {
          organizationId: ctx.organizationId,
          reference,
          customerId: ctx.customerId,
          siteId: site.id,
          bookingMode: "ALTERNATIVE",
          collectionType: "STANDARD",
          priority: "NORMAL",
          status: "REQUESTED",
          address: site.address,
          postcode: site.postcode,
          contactName: site.contactName || user?.name || null,
          contactPhone: site.contactPhone || null,
          contactEmail: site.contactEmail || user?.email || null,
          equipmentCategories: ["Buyback / Sell Equipment", ...categories],
          itemEstimate: totalUnits,
          estimatedAssetValue,
          proofPhotos: data.photos,
          specialHandling: `BUYBACK VALUATION — ${totalUnits} units (${payoutLabel})`,
          customerInstructions: [itemLines, data.notes].filter(Boolean).join("\n\nNotes: "),
        },
      });

      await recordStatusChange(tx, {
        collectionId: col.id,
        organizationId: ctx.organizationId,
        fromStatus: null,
        toStatus: "REQUESTED",
        changedByUserId: ctx.userId,
        changedByName: user?.name || user?.email,
        reason: `Customer submitted ${totalUnits} item(s) for buyback valuation`,
      });

      await tx.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action: "PORTAL_BUYBACK_REQUESTED",
          entityType: "Collection",
          entityId: col.id,
          details: {
            reference,
            totalUnits,
            payoutPreference: data.payoutPreference,
            photoCount: data.photos.length,
            items: data.items,
          },
        },
      });

      return col;
    });

    await notifyCommercialStaff({
      organizationId: ctx.organizationId,
      roles: ["OWNER", "ADMIN", "OPERATIONS"],
      title: `Equipment Buyback Valuation Request (${reference})`,
      message: `${ctx.customerAccess.customer.name} submitted ${totalUnits} unit(s)${
        data.photos.length > 0 ? ` with ${data.photos.length} photo(s)` : ""
      } for resale/buyback valuation (${payoutLabel}): ${itemLines.slice(0, 220)}`,
      entityType: "Collection",
      entityId: created.id,
      actionUrl: `/dashboard/collections/${created.id}`,
    });

    revalidatePath("/portal/funds");
    revalidatePath("/portal/collections");
    revalidatePath("/portal/dashboard");

    return { success: true, reference };
  } catch (error) {
    console.error("Submit buyback request error:", error);
    return { error: "Failed to submit equipment valuation request" };
  }
}

// ============================================
// REQUEST PAYOUT FOR AN APPROVED REBATE
// ============================================

const payoutRequestSchema = z.object({
  rebateId: z.string().min(1),
  payoutMethod: z.enum(["BACS", "CREDIT_NOTE"]).default("BACS"),
  accountReference: z.string().trim().max(160).optional(),
});

export async function requestRebatePayout(input: {
  rebateId: string;
  payoutMethod: "BACS" | "CREDIT_NOTE";
  accountReference?: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const ctx = await requireCustomerAccess();
    const parsed = payoutRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid payout details" };
    }

    const [rebate, user] = await Promise.all([
      prisma.customerRebate.findFirst({
        where: {
          id: parsed.data.rebateId,
          organizationId: ctx.organizationId,
          customerId: ctx.customerId,
        },
      }),
      prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { name: true, email: true },
      }),
    ]);

    if (!rebate) {
      return { error: "Rebate statement not found" };
    }

    if (rebate.status !== "REBATE_APPROVED") {
      return { error: "Only approved rebate statements are eligible for payout requests" };
    }

    const noteLine = `Customer payout requested (${parsed.data.payoutMethod}${
      parsed.data.accountReference ? ` — ${parsed.data.accountReference}` : ""
    }) by ${user?.name || user?.email || "Portal User"} on ${new Date().toLocaleDateString(
      "en-GB"
    )}`;

    await prisma.customerRebate.update({
      where: { id: rebate.id },
      data: {
        notes: [rebate.notes, noteLine].filter(Boolean).join("\n"),
      },
    });

    await notifyCommercialStaff({
      organizationId: ctx.organizationId,
      roles: ["OWNER", "ADMIN"],
      title: `Rebate Payout Requested (${rebate.reference})`,
      message: `${ctx.customerAccess.customer.name} requested ${parsed.data.payoutMethod} payout for ${
        rebate.reference
      } (£${(rebate.finalAmount / 100).toFixed(2)}).`,
      entityType: "CustomerRebate",
      entityId: rebate.id,
      actionUrl: "/dashboard/rebates",
    });

    await prisma.auditLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "PORTAL_REBATE_PAYOUT_REQUESTED",
        entityType: "CustomerRebate",
        entityId: rebate.id,
        details: parsed.data,
      },
    });

    revalidatePath("/portal/rebates");
    revalidatePath("/portal/funds");
    return { success: true };
  } catch (error) {
    console.error("Request rebate payout error:", error);
    return { error: "Failed to request rebate payout" };
  }
}

// ============================================
// RESPOND TO PORTAL QUOTE (ACCEPT / DECLINE)
// ============================================

export async function respondToPortalQuote(input: {
  quoteId: string;
  decision: "ACCEPT" | "DECLINE";
  notes?: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const ctx = await requireCustomerAccess();

    const [quote, user] = await Promise.all([
      prisma.quote.findFirst({
        where: {
          id: input.quoteId,
          organizationId: ctx.organizationId,
          customerId: ctx.customerId,
        },
      }),
      prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { name: true, email: true },
      }),
    ]);

    if (!quote) return { error: "Quote not found" };
    if (quote.status !== "QUOTE_SENT") {
      return { error: "Only sent quotes awaiting response can be accepted or declined" };
    }

    const nextStatus = input.decision === "ACCEPT" ? "QUOTE_ACCEPTED" : "QUOTE_REJECTED";
    const actorName = user?.name || user?.email || "Portal User";

    await prisma.$transaction(async (tx) => {
      await tx.quote.update({
        where: { id: quote.id },
        data: {
          status: nextStatus,
          respondedAt: new Date(),
          acceptedByName: actorName,
          acceptedByEmail: user?.email || null,
          responseNotes: input.notes?.trim() || null,
        },
      });

      if (input.decision === "ACCEPT" && quote.collectionId) {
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
            chargesAcceptedBy: actorName,
            chargesAcceptedMethod: "portal",
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action:
            input.decision === "ACCEPT"
              ? "PORTAL_QUOTE_ACCEPTED"
              : "PORTAL_QUOTE_DECLINED",
          entityType: "Quote",
          entityId: quote.id,
          details: { reference: quote.reference, notes: input.notes || null },
        },
      });
    });

    await notifyCommercialStaff({
      organizationId: ctx.organizationId,
      roles: ["OWNER", "ADMIN", "OPERATIONS"],
      title: `Quote ${quote.reference} ${
        input.decision === "ACCEPT" ? "Accepted" : "Declined"
      }`,
      message: `${ctx.customerAccess.customer.name} (${actorName}) ${
        input.decision === "ACCEPT" ? "accepted" : "declined"
      } quote ${quote.reference}.`,
      entityType: "Quote",
      entityId: quote.id,
      actionUrl: "/dashboard/quotes",
    });

    revalidatePath("/portal/quotes");
    revalidatePath("/dashboard/quotes");
    if (quote.collectionId) {
      revalidatePath(`/portal/collections/${quote.collectionId}`);
      revalidatePath(`/dashboard/collections/${quote.collectionId}`);
    }

    return { success: true };
  } catch (error) {
    console.error("Respond to portal quote error:", error);
    return { error: "Failed to record quote decision" };
  }
}
