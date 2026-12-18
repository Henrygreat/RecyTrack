"use server";

import { prisma } from "@/lib/prisma";
import { requireMember, MANAGEMENT_ROLES } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RebateStatus } from "@prisma/client";

const createRebateSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  periodStart: z.string().min(1, "Period start is required"),
  periodEnd: z.string().min(1, "Period end is required"),
  rebatePercentage: z.coerce.number().min(0).max(100),
  manualAssetValuePounds: z.coerce.number().min(0).optional(),
  manualAssetCount: z.coerce.number().int().min(0).optional(),
  adjustmentsPounds: z.coerce.number().default(0),
  notes: z.string().max(1000).optional(),
});

export interface RebateActionResult {
  success?: boolean;
  error?: string;
  rebateId?: string;
}

async function generateRebateReference(organizationId: string): Promise<string> {
  const count = await prisma.customerRebate.count({ where: { organizationId } });
  const nextNumber = count + 1;
  const candidate = `REB-${String(nextNumber).padStart(4, "0")}`;

  const exists = await prisma.customerRebate.findFirst({
    where: { organizationId, reference: candidate },
    select: { id: true },
  });

  if (!exists) return candidate;
  return `REB-${String(nextNumber).padStart(4, "0")}-${Date.now().toString().slice(-4)}`;
}

export async function createCustomerRebate(input: {
  customerId: string;
  periodStart: string;
  periodEnd: string;
  rebatePercentage: number;
  manualAssetValuePounds?: number;
  manualAssetCount?: number;
  adjustmentsPounds?: number;
  notes?: string;
}): Promise<RebateActionResult> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const parsed = createRebateSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid rebate details" };
    }

    const data = parsed.data;
    const periodStart = new Date(`${data.periodStart}T00:00:00.000Z`);
    const periodEnd = new Date(`${data.periodEnd}T23:59:59.999Z`);

    if (periodEnd < periodStart) {
      return { error: "Period end date must be on or after start date" };
    }

    const customer = await prisma.customer.findFirst({
      where: { id: data.customerId, organizationId },
      select: { id: true, name: true },
    });

    if (!customer) {
      return { error: "Customer not found" };
    }

    // Aggregate realized asset revenues for this customer in the period
    const revenues = await prisma.assetRevenue.findMany({
      where: {
        organizationId,
        realizedAt: { gte: periodStart, lte: periodEnd },
        asset: { customerId: data.customerId },
      },
      select: { assetId: true, netAmount: true },
    });

    const uniqueAssets = new Set(revenues.map((r) => r.assetId));
    const realizedValuePence = revenues.reduce((sum, r) => sum + r.netAmount, 0);

    const totalAssetValue =
      data.manualAssetValuePounds !== undefined && data.manualAssetValuePounds > 0
        ? Math.round(data.manualAssetValuePounds * 100)
        : realizedValuePence;

    const assetCount =
      data.manualAssetCount !== undefined && data.manualAssetCount > 0
        ? data.manualAssetCount
        : uniqueAssets.size;

    const calculatedAmount = Math.round(totalAssetValue * (data.rebatePercentage / 100));
    const adjustments = Math.round((data.adjustmentsPounds || 0) * 100);
    const finalAmount = Math.max(0, calculatedAmount + adjustments);

    const reference = await generateRebateReference(organizationId);

    const rebate = await prisma.$transaction(async (tx) => {
      const created = await tx.customerRebate.create({
        data: {
          organizationId,
          customerId: data.customerId,
          reference,
          periodStart,
          periodEnd,
          assetCount,
          totalAssetValue,
          rebatePercentage: data.rebatePercentage,
          calculatedAmount,
          adjustments,
          finalAmount,
          currency: "GBP",
          status: "REBATE_CALCULATED",
          notes: data.notes?.trim() || null,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "CUSTOMER_REBATE_CREATED",
          entityType: "CustomerRebate",
          entityId: created.id,
          details: {
            reference,
            customerId: data.customerId,
            totalAssetValue,
            rebatePercentage: data.rebatePercentage,
            finalAmount,
          },
        },
      });

      return created;
    });

    revalidatePath("/dashboard/rebates");
    return { success: true, rebateId: rebate.id };
  } catch (error) {
    console.error("Create customer rebate error:", error);
    return { error: "Failed to create customer rebate" };
  }
}

export async function updateRebateStatus(input: {
  rebateId: string;
  status: RebateStatus;
  paymentMethod?: string;
  paymentReference?: string;
}): Promise<RebateActionResult> {
  try {
    const { organizationId, userId } = await requireMember(undefined, MANAGEMENT_ROLES);

    const [rebate, user] = await Promise.all([
      prisma.customerRebate.findFirst({
        where: { id: input.rebateId, organizationId },
        select: { id: true, reference: true, status: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
    ]);

    if (!rebate) {
      return { error: "Rebate record not found" };
    }

    await prisma.$transaction(async (tx) => {
      await tx.customerRebate.update({
        where: { id: rebate.id },
        data: {
          status: input.status,
          ...(input.status === "REBATE_APPROVED"
            ? {
                approvedAt: new Date(),
                approvedByUserId: userId,
                approvedByName: user?.name || user?.email || null,
              }
            : {}),
          ...(input.status === "REBATE_PAID"
            ? {
                paidAt: new Date(),
                paidByUserId: userId,
                paymentMethod: input.paymentMethod?.trim() || "BACS",
                paymentReference: input.paymentReference?.trim() || null,
              }
            : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: "CUSTOMER_REBATE_STATUS_UPDATED",
          entityType: "CustomerRebate",
          entityId: rebate.id,
          details: {
            reference: rebate.reference,
            fromStatus: rebate.status,
            toStatus: input.status,
            paymentMethod: input.paymentMethod,
            paymentReference: input.paymentReference,
          },
        },
      });
    });

    revalidatePath("/dashboard/rebates");
    return { success: true, rebateId: rebate.id };
  } catch (error) {
    console.error("Update rebate status error:", error);
    return { error: "Failed to update rebate status" };
  }
}
