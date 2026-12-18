"use server";

import { prisma } from "@/lib/prisma";
import { requireMember, MANAGEMENT_ROLES } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ChargeType, CostCategory, Prisma, RevenueCategory, ServiceType } from "@prisma/client";

const addChargeSchema = z.object({
  collectionId: z.string().min(1),
  serviceType: z.enum([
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
  ]),
  chargeType: z.enum([
    "FREE",
    "CONDITIONAL_FREE",
    "INCLUDED_IN_CONTRACT",
    "FIXED",
    "PER_ITEM",
    "PER_WEIGHT",
    "PER_DISTANCE",
    "PERCENTAGE",
    "QUOTE_REQUIRED",
    "CUSTOM",
  ]).default("FIXED"),
  description: z.string().trim().min(1, "Description is required").max(200),
  quantity: z.coerce.number().int().min(1).default(1),
  unit: z.string().trim().max(30).optional(),
  unitPricePounds: z.coerce.number().min(0),
  taxRate: z.coerce.number().min(0).max(100).default(20),
});

const addCostSchema = z.object({
  collectionId: z.string().min(1),
  costCategory: z.enum([
    "COST_TRANSPORT_FUEL",
    "COST_TRANSPORT_VEHICLE",
    "COST_TRANSPORT_DRIVER",
    "COST_TRANSPORT_TOLLS",
    "COST_PROCESSING_LABOUR",
    "COST_PROCESSING_MATERIALS",
    "COST_DATA_ERASURE",
    "COST_DESTRUCTION",
    "COST_DISPOSAL",
    "COST_CERTIFICATION",
    "COST_OVERHEAD",
    "COST_OTHER",
  ]),
  description: z.string().trim().min(1, "Description is required").max(200),
  amountPounds: z.coerce.number().min(0),
  sourceType: z.enum(["ACTUAL", "ESTIMATED", "STANDARD"]).default("ACTUAL"),
  sourceReference: z.string().trim().max(120).optional(),
});

async function recalculateCollectionChargeTotals(
  tx: Prisma.TransactionClient,
  collectionId: string,
  organizationId: string
) {
  const charges = await tx.collectionCharge.findMany({
    where: { collectionId, organizationId },
  });

  const activeCharges = charges.filter((c) => !c.isWaived);
  const subtotal = activeCharges.reduce((sum, c) => sum + c.lineTotal, 0);
  const taxAmount = activeCharges.reduce((sum, c) => sum + c.taxAmount, 0);
  const totalCharge = subtotal + taxAmount;

  await tx.collection.update({
    where: { id: collectionId },
    data: {
      subtotalCharges: subtotal,
      taxAmount,
      totalCharge,
      isFreeCollection: totalCharge === 0,
      chargeableStatus:
        charges.length === 0
          ? "CHARGEABLE_FREE"
          : totalCharge === 0
          ? "CHARGEABLE_WAIVED"
          : "CHARGEABLE_YES",
      invoiceRequired: totalCharge > 0,
    },
  });
}

export async function addCollectionCharge(input: {
  collectionId: string;
  serviceType: ServiceType;
  chargeType?: ChargeType;
  description: string;
  quantity: number;
  unit?: string;
  unitPricePounds: number;
  taxRate: number;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const parsed = addChargeSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid charge input" };
    }

    const data = parsed.data;
    const collection = await prisma.collection.findFirst({
      where: { id: data.collectionId, organizationId },
      select: { id: true },
    });

    if (!collection) return { error: "Collection not found" };

    const unitPrice = Math.round(data.unitPricePounds * 100);
    const lineTotal = unitPrice * data.quantity;
    const taxAmount = Math.round(lineTotal * (data.taxRate / 100));

    await prisma.$transaction(async (tx) => {
      await tx.collectionCharge.create({
        data: {
          collectionId: collection.id,
          organizationId,
          serviceType: data.serviceType,
          chargeType: data.chargeType,
          description: data.description,
          quantity: data.quantity,
          unit: data.unit || null,
          unitPrice,
          lineTotal,
          sourceType: "MANUAL",
          taxRate: data.taxRate,
          taxAmount,
        },
      });

      await recalculateCollectionChargeTotals(tx, collection.id, organizationId);

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "COLLECTION_CHARGE_ADDED",
          entityType: "Collection",
          entityId: collection.id,
          details: { description: data.description, lineTotal, taxAmount },
        },
      });
    });

    revalidatePath(`/dashboard/collections/${collection.id}`);
    return { success: true };
  } catch (error) {
    console.error("Add collection charge error:", error);
    return { error: "Failed to add charge" };
  }
}

export async function toggleWaiveCollectionCharge(
  chargeId: string,
  waiveReason?: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const charge = await prisma.collectionCharge.findFirst({
      where: { id: chargeId, organizationId },
    });

    if (!charge) return { error: "Charge not found" };

    await prisma.$transaction(async (tx) => {
      await tx.collectionCharge.update({
        where: { id: charge.id },
        data: {
          isWaived: !charge.isWaived,
          waiveReason: !charge.isWaived ? waiveReason?.trim() || "Waived by staff" : null,
        },
      });

      await recalculateCollectionChargeTotals(tx, charge.collectionId, organizationId);

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "COLLECTION_CHARGE_WAIVE_TOGGLED",
          entityType: "CollectionCharge",
          entityId: charge.id,
          details: { isWaived: !charge.isWaived, waiveReason },
        },
      });
    });

    revalidatePath(`/dashboard/collections/${charge.collectionId}`);
    return { success: true };
  } catch (error) {
    console.error("Toggle waive charge error:", error);
    return { error: "Failed to update charge" };
  }
}

export async function deleteCollectionCharge(
  chargeId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { organizationId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const charge = await prisma.collectionCharge.findFirst({
      where: { id: chargeId, organizationId },
      select: { id: true, collectionId: true },
    });

    if (!charge) return { error: "Charge not found" };

    await prisma.$transaction(async (tx) => {
      await tx.collectionCharge.delete({ where: { id: charge.id } });
      await recalculateCollectionChargeTotals(tx, charge.collectionId, organizationId);
    });

    revalidatePath(`/dashboard/collections/${charge.collectionId}`);
    return { success: true };
  } catch (error) {
    console.error("Delete collection charge error:", error);
    return { error: "Failed to delete charge" };
  }
}

export async function addCollectionCost(input: {
  collectionId: string;
  costCategory: CostCategory;
  description: string;
  amountPounds: number;
  sourceType?: "ACTUAL" | "ESTIMATED" | "STANDARD";
  sourceReference?: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const parsed = addCostSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid cost input" };
    }

    const data = parsed.data;
    const [collection, user] = await Promise.all([
      prisma.collection.findFirst({
        where: { id: data.collectionId, organizationId },
        select: { id: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
    ]);

    if (!collection) return { error: "Collection not found" };

    const amount = Math.round(data.amountPounds * 100);

    await prisma.$transaction(async (tx) => {
      await tx.collectionCost.create({
        data: {
          collectionId: collection.id,
          organizationId,
          costCategory: data.costCategory,
          description: data.description,
          amount,
          currency: "GBP",
          sourceType: data.sourceType,
          sourceReference: data.sourceReference || null,
          recordedByUserId: userId,
          recordedByName: user?.name || user?.email || null,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "COLLECTION_COST_ADDED",
          entityType: "Collection",
          entityId: collection.id,
          details: { costCategory: data.costCategory, description: data.description, amount },
        },
      });
    });

    revalidatePath(`/dashboard/collections/${collection.id}`);
    return { success: true };
  } catch (error) {
    console.error("Add collection cost error:", error);
    return { error: "Failed to record internal cost" };
  }
}

export async function deleteCollectionCost(
  costId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { organizationId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const cost = await prisma.collectionCost.findFirst({
      where: { id: costId, organizationId },
      select: { id: true, collectionId: true },
    });

    if (!cost) return { error: "Cost record not found" };

    await prisma.collectionCost.delete({ where: { id: cost.id } });
    revalidatePath(`/dashboard/collections/${cost.collectionId}`);
    return { success: true };
  } catch (error) {
    console.error("Delete collection cost error:", error);
    return { error: "Failed to delete cost" };
  }
}

const addAssetRevenueSchema = z.object({
  collectionId: z.string().min(1),
  assetId: z.string().min(1, "Select an asset"),
  revenueCategory: z.enum([
    "REVENUE_RESALE",
    "REVENUE_REFURBISHMENT",
    "REVENUE_PARTS",
    "REVENUE_SCRAP_METAL",
    "REVENUE_SCRAP_PLASTIC",
    "REVENUE_SCRAP_OTHER",
    "REVENUE_PRECIOUS_METALS",
    "REVENUE_OTHER",
  ]),
  description: z.string().trim().min(1, "Description is required").max(200),
  grossAmountPounds: z.coerce.number().min(0.01, "Resale amount must be greater than 0"),
  deductionsPounds: z.coerce.number().min(0).default(0),
  rebateApplicable: z.boolean().default(true),
  rebatePercentage: z.coerce.number().min(0).max(100).default(20),
  buyerName: z.string().trim().max(120).optional(),
});

export async function recordAssetResaleRevenue(input: {
  collectionId: string;
  assetId: string;
  revenueCategory: RevenueCategory;
  description: string;
  grossAmountPounds: number;
  deductionsPounds?: number;
  rebateApplicable: boolean;
  rebatePercentage: number;
  buyerName?: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const parsed = addAssetRevenueSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid resale revenue data" };
    }

    const data = parsed.data;
    const [asset, user] = await Promise.all([
      prisma.asset.findFirst({
        where: {
          id: data.assetId,
          collectionId: data.collectionId,
          organizationId,
        },
        select: { id: true, assetTag: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
    ]);

    if (!asset) return { error: "Asset not found in this collection" };

    const grossAmount = Math.round(data.grossAmountPounds * 100);
    const deductions = Math.round((data.deductionsPounds || 0) * 100);
    const netAmount = Math.max(0, grossAmount - deductions);
    const rebateAmount = data.rebateApplicable
      ? Math.round(netAmount * (data.rebatePercentage / 100))
      : 0;

    await prisma.$transaction(async (tx) => {
      await tx.assetRevenue.create({
        data: {
          assetId: asset.id,
          organizationId,
          revenueCategory: data.revenueCategory,
          description: data.description,
          grossAmount,
          deductions,
          netAmount,
          currency: "GBP",
          transactionType: "SALE",
          buyerName: data.buyerName || null,
          rebateApplicable: data.rebateApplicable,
          rebatePercentage: data.rebateApplicable ? data.rebatePercentage : null,
          rebateAmount: data.rebateApplicable ? rebateAmount : null,
          recordedByUserId: userId,
          recordedByName: user?.name || user?.email || null,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "ASSET_REVENUE_RECORDED",
          entityType: "Asset",
          entityId: asset.id,
          details: {
            assetTag: asset.assetTag,
            netAmount,
            rebateApplicable: data.rebateApplicable,
            rebateAmount,
          },
        },
      });
    });

    revalidatePath(`/dashboard/collections/${data.collectionId}`);
    revalidatePath("/portal/funds");
    revalidatePath("/dashboard/rebates");
    return { success: true };
  } catch (error) {
    console.error("Record asset resale revenue error:", error);
    return { error: "Failed to record asset resale revenue" };
  }
}
