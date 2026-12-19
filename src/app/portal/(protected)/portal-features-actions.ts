"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canAccessSite, requireCustomerAccess } from "@/lib/portal-access";
import { checkInvitationRateLimit } from "@/lib/rate-limit";
import { isEmailConfigured, sendInvitationEmail } from "@/lib/email";
import { generateCollectionReference, recordStatusChange } from "@/lib/collections";
import { createSupportThreadWithMessage } from "@/lib/support-chat";
import type { CustomerRole, Role } from "@prisma/client";

// ============================================
// INTERNAL HELPER: NOTIFY STAFF
// ============================================

async function notifyOrgStaff(params: {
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
// SELF-SERVICE DELEGATE INVITATIONS
// ============================================

const inviteDelegateSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  role: z.enum(["CUSTOMER_USER", "CUSTOMER_ADMIN"]).default("CUSTOMER_USER"),
  siteId: z.string().optional(),
});

export async function invitePortalDelegate(input: {
  email: string;
  role: CustomerRole;
  siteId?: string;
}): Promise<{ success?: boolean; error?: string; emailSent?: boolean }> {
  try {
    const ctx = await requireCustomerAccess();
    if (!ctx.isAdmin) {
      return { error: "Only Customer Administrators can appoint delegates" };
    }

    const parsed = inviteDelegateSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid invitation details" };
    }

    const email = parsed.data.email.toLowerCase();
    const role = parsed.data.role as CustomerRole;
    const siteId = parsed.data.siteId || undefined;

    const rate = await checkInvitationRateLimit(email);
    if (!rate.success) {
      return {
        error: `Too many invitations sent to this email. Try again in ${Math.ceil(
          (rate.retryAfterSeconds || 60) / 60
        )} minutes.`,
      };
    }

    if (siteId) {
      if (!canAccessSite(ctx, siteId)) {
        return { error: "You do not have access to the selected site" };
      }
      const site = await prisma.site.findFirst({
        where: {
          id: siteId,
          customerId: ctx.customerId,
          organizationId: ctx.organizationId,
          isActive: true,
        },
        select: { id: true },
      });
      if (!site) {
        return { error: "Selected site not found" };
      }
    }

    const existingAccess = await prisma.customerAccess.findFirst({
      where: {
        customerId: ctx.customerId,
        user: { email },
      },
      select: { id: true },
    });

    if (existingAccess) {
      return { error: "This user already has portal access to your account" };
    }

    const existingInvite = await prisma.customerInvitation.findFirst({
      where: {
        customerId: ctx.customerId,
        organizationId: ctx.organizationId,
        email,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });

    if (existingInvite) {
      return { error: "An active invitation is already pending for this email" };
    }

    const inviter = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { name: true, email: true },
    });

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const invitation = await prisma.customerInvitation.create({
      data: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        siteId: siteId || null,
        email,
        role,
        token,
        expiresAt,
        invitedByUserId: ctx.userId,
      },
    });

    let emailSent = false;
    if (isEmailConfigured()) {
      const sendResult = await sendInvitationEmail({
        to: email,
        customerName: ctx.customerAccess.customer.name,
        invitedByName: inviter?.name || inviter?.email || "Portal Administrator",
        role,
        token,
        expiresAt,
      });

      emailSent = sendResult.success;
      await prisma.customerInvitation.update({
        where: { id: invitation.id },
        data: sendResult.success
          ? {
              emailSentAt: new Date(),
              emailMessageId: sendResult.messageId || null,
            }
          : {
              emailFailedAt: new Date(),
              emailFailureReason: sendResult.error || "Email delivery failed",
            },
      });
    }

    await prisma.auditLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "PORTAL_DELEGATE_INVITED",
        entityType: "CustomerInvitation",
        entityId: invitation.id,
        details: { email, role, siteId: siteId || null, emailSent },
      },
    });

    revalidatePath("/portal/users");
    return { success: true, emailSent };
  } catch (error) {
    console.error("Invite portal delegate error:", error);
    return { error: "Failed to invite delegate. Please try again." };
  }
}

// ============================================
// REQUEST A DELIVERY (CAGE / BIN DELIVERY)
// ============================================

const CONTAINER_LABELS: Record<string, string> = {
  LOCKABLE_ROLL_CAGE: "Lockable Roll Cage",
  WEEE_WHEELIE_BIN: "WEEE Wheelie Bin (240L)",
  PALLET_BOX: "Heavy-Duty Pallet Box",
  BATTERY_BIN: "Hazardous Battery Drum",
  MEDIA_CONSOLE: "Secure Data Media Console",
};

const containerDeliverySchema = z.object({
  siteId: z.string().min(1, "Please select a site"),
  containerType: z.enum([
    "LOCKABLE_ROLL_CAGE",
    "WEEE_WHEELIE_BIN",
    "PALLET_BOX",
    "BATTERY_BIN",
    "MEDIA_CONSOLE",
  ]),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(20),
  preferredDate: z.string().min(1, "Please select a preferred delivery date"),
  contactName: z.string().trim().min(1, "Contact name is required").max(120),
  contactPhone: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function requestContainerDelivery(input: {
  siteId: string;
  containerType:
    | "LOCKABLE_ROLL_CAGE"
    | "WEEE_WHEELIE_BIN"
    | "PALLET_BOX"
    | "BATTERY_BIN"
    | "MEDIA_CONSOLE";
  quantity: number;
  preferredDate: string;
  contactName: string;
  contactPhone?: string;
  notes?: string;
}): Promise<{ success?: boolean; error?: string; reference?: string }> {
  try {
    const ctx = await requireCustomerAccess();
    const parsed = containerDeliverySchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid delivery request" };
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

    if (!site) return { error: "Site not found or inactive" };

    const containerLabel = CONTAINER_LABELS[data.containerType] || data.containerType;
    const reference = await generateCollectionReference(ctx.organizationId);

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
          requestedDate: new Date(`${data.preferredDate}T12:00:00.000Z`),
          status: "REQUESTED",
          address: site.address,
          postcode: site.postcode,
          contactName: data.contactName,
          contactPhone: data.contactPhone || site.contactPhone || null,
          contactEmail: site.contactEmail || user?.email || null,
          equipmentCategories: ["Cage/Bin Delivery", containerLabel],
          itemEstimate: data.quantity,
          specialHandling: `CAGE / BIN DELIVERY — ${data.quantity} × ${containerLabel}`,
          customerInstructions: data.notes || null,
        },
      });

      await recordStatusChange(tx, {
        collectionId: col.id,
        organizationId: ctx.organizationId,
        fromStatus: null,
        toStatus: "REQUESTED",
        changedByUserId: ctx.userId,
        changedByName: user?.name || user?.email,
        reason: `Customer requested delivery of ${data.quantity} × ${containerLabel}`,
      });

      await tx.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action: "PORTAL_CONTAINER_DELIVERY_REQUESTED",
          entityType: "Collection",
          entityId: col.id,
          details: {
            reference,
            siteId: site.id,
            containerType: data.containerType,
            quantity: data.quantity,
            preferredDate: data.preferredDate,
          },
        },
      });

      return col;
    });

    await notifyOrgStaff({
      organizationId: ctx.organizationId,
      roles: ["OWNER", "ADMIN", "OPERATIONS"],
      title: `Cage/Bin Delivery Request (${reference})`,
      message: `${ctx.customerAccess.customer.name} (${site.name}) requested ${data.quantity} × ${containerLabel} for ${data.preferredDate}.`,
      entityType: "Collection",
      entityId: created.id,
      actionUrl: `/dashboard/collections/${created.id}`,
    });

    revalidatePath("/portal/delivery");
    revalidatePath("/portal/collections");
    revalidatePath("/portal/dashboard");

    return { success: true, reference };
  } catch (error) {
    console.error("Request container delivery error:", error);
    return { error: "Failed to submit delivery request" };
  }
}

// ============================================
// REQUEST A DISPATCH (SELF-SHIP / COURIER INBOUND)
// ============================================

const dispatchRequestSchema = z.object({
  siteId: z.string().min(1, "Please select dispatch origin site"),
  courierName: z.string().trim().min(1, "Courier or carrier name is required").max(100),
  trackingNumber: z.string().trim().max(120).optional(),
  packageCount: z.coerce.number().int().min(1).max(500),
  itemEstimate: z.coerce.number().int().min(1).max(10000),
  expectedArrivalDate: z.string().min(1, "Expected arrival date is required"),
  equipmentCategories: z.array(z.string()).min(1, "Select at least one equipment category"),
  requiresDataErasure: z.boolean().default(true),
  notes: z.string().trim().max(1000).optional(),
});

export async function requestCustomerDispatch(input: {
  siteId: string;
  courierName: string;
  trackingNumber?: string;
  packageCount: number;
  itemEstimate: number;
  expectedArrivalDate: string;
  equipmentCategories: string[];
  requiresDataErasure: boolean;
  notes?: string;
}): Promise<{ success?: boolean; error?: string; reference?: string }> {
  try {
    const ctx = await requireCustomerAccess();
    const parsed = dispatchRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid dispatch details" };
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

    if (!site) return { error: "Site not found or inactive" };

    const reference = await generateCollectionReference(ctx.organizationId);
    const trackingSummary = data.trackingNumber
      ? `${data.courierName} (Ref: ${data.trackingNumber})`
      : data.courierName;

    const created = await prisma.$transaction(async (tx) => {
      const col = await tx.collection.create({
        data: {
          organizationId: ctx.organizationId,
          reference,
          customerId: ctx.customerId,
          siteId: site.id,
          bookingMode: "ALTERNATIVE",
          collectionType: data.requiresDataErasure ? "SECURE_DATA" : "STANDARD",
          priority: "NORMAL",
          requestedDate: new Date(`${data.expectedArrivalDate}T12:00:00.000Z`),
          status: "REQUESTED",
          address: site.address,
          postcode: site.postcode,
          contactName: site.contactName || user?.name || null,
          contactPhone: site.contactPhone || null,
          contactEmail: site.contactEmail || user?.email || null,
          vehicleReg: trackingSummary.slice(0, 80),
          equipmentCategories: ["Customer Dispatch", ...data.equipmentCategories],
          itemEstimate: data.itemEstimate,
          specialHandling: `INBOUND DISPATCH — ${data.packageCount} parcels/pallets via ${trackingSummary}`,
          customerInstructions: data.notes || null,
        },
      });

      await recordStatusChange(tx, {
        collectionId: col.id,
        organizationId: ctx.organizationId,
        fromStatus: null,
        toStatus: "REQUESTED",
        changedByUserId: ctx.userId,
        changedByName: user?.name || user?.email,
        reason: `Customer pre-advised inbound dispatch via ${trackingSummary}`,
      });

      await tx.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action: "PORTAL_DISPATCH_REQUESTED",
          entityType: "Collection",
          entityId: col.id,
          details: {
            reference,
            courierName: data.courierName,
            trackingNumber: data.trackingNumber || null,
            packageCount: data.packageCount,
            itemEstimate: data.itemEstimate,
            expectedArrivalDate: data.expectedArrivalDate,
          },
        },
      });

      return col;
    });

    await notifyOrgStaff({
      organizationId: ctx.organizationId,
      roles: ["OWNER", "ADMIN", "OPERATIONS", "WAREHOUSE"],
      title: `Inbound Customer Dispatch (${reference})`,
      message: `${ctx.customerAccess.customer.name} dispatched ${data.packageCount} parcel(s) (~${data.itemEstimate} items) via ${trackingSummary}, arriving ${data.expectedArrivalDate}.`,
      entityType: "Collection",
      entityId: created.id,
      actionUrl: `/dashboard/collections/${created.id}`,
    });

    revalidatePath("/portal/dispatch");
    revalidatePath("/portal/collections");
    revalidatePath("/portal/dashboard");

    return { success: true, reference };
  } catch (error) {
    console.error("Request customer dispatch error:", error);
    return { error: "Failed to schedule dispatch" };
  }
}

// ============================================
// NOTIFICATIONS
// ============================================

export async function markPortalNotificationRead(
  notificationId: string
): Promise<{ success: boolean }> {
  const ctx = await requireCustomerAccess();
  await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId: ctx.userId,
      organizationId: ctx.organizationId,
    },
    data: { isRead: true, readAt: new Date() },
  });
  revalidatePath("/portal/notifications");
  revalidatePath("/portal/dashboard");
  return { success: true };
}

export async function markAllPortalNotificationsRead(): Promise<{ success: boolean }> {
  const ctx = await requireCustomerAccess();
  await prisma.notification.updateMany({
    where: {
      userId: ctx.userId,
      organizationId: ctx.organizationId,
      isRead: false,
    },
    data: { isRead: true, readAt: new Date() },
  });
  revalidatePath("/portal/notifications");
  revalidatePath("/portal/dashboard");
  return { success: true };
}

// ============================================
// SUPPORT CHAT / HELP MESSAGE
// ============================================

const supportMessageSchema = z.object({
  category: z.string().trim().min(1).max(60),
  subject: z.string().trim().min(1, "Please enter a brief subject").max(150),
  message: z.string().trim().min(1, "Please enter a message").max(2000),
});

export async function submitPortalSupportMessage(input: {
  category: string;
  subject: string;
  message: string;
}): Promise<{ success?: boolean; threadId?: string; error?: string }> {
  try {
    const ctx = await requireCustomerAccess();
    const parsed = supportMessageSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid support message" };
    }

    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { name: true, email: true },
    });

    const senderName = user?.name || user?.email || "Portal User";

    const { thread } = await createSupportThreadWithMessage({
      organizationId: ctx.organizationId,
      customerId: ctx.customerId,
      customerName: ctx.customerAccess.customer.name,
      userId: ctx.userId,
      senderName,
      senderEmail: user?.email,
      category: parsed.data.category,
      subject: parsed.data.subject,
      body: parsed.data.message,
    });

    await notifyOrgStaff({
      organizationId: ctx.organizationId,
      roles: ["OWNER", "ADMIN", "OPERATIONS"],
      title: `Support Chat: ${thread.subject}`,
      message: `${ctx.customerAccess.customer.name} (${senderName}) [${thread.category}]: ${thread.lastMessagePreview}`,
      entityType: "SupportThread",
      entityId: thread.id,
      actionUrl: `/dashboard/support?thread=${encodeURIComponent(thread.id)}`,
    });

    await prisma.auditLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "PORTAL_SUPPORT_MESSAGE",
        entityType: "SupportThread",
        entityId: thread.id,
        details: { ...parsed.data, customerId: ctx.customerId },
      },
    });

    return { success: true, threadId: thread.id };
  } catch (error) {
    console.error("Submit support message error:", error);
    return { error: "Could not send support message. Please try again." };
  }
}

// ============================================
// REFER A FRIEND
// ============================================

const referralSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(150),
  contactName: z.string().trim().min(2, "Contact name is required").max(120),
  contactEmail: z.string().trim().email("Valid email address is required"),
  notes: z.string().trim().max(500).optional(),
});

export async function submitCustomerReferral(input: {
  companyName: string;
  contactName: string;
  contactEmail: string;
  notes?: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const ctx = await requireCustomerAccess();
    const parsed = referralSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Please check referral details" };
    }

    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { name: true, email: true },
    });

    await notifyOrgStaff({
      organizationId: ctx.organizationId,
      roles: ["OWNER", "ADMIN", "OPERATIONS"],
      title: `New Customer Referral from ${ctx.customerAccess.customer.name}`,
      message: `${user?.name || user?.email || "A customer"} referred ${parsed.data.companyName} (${parsed.data.contactName} — ${parsed.data.contactEmail}).`,
      entityType: "Customer",
      entityId: ctx.customerId,
      actionUrl: `/dashboard/customers/${ctx.customerId}`,
      metadata: parsed.data,
    });

    await prisma.auditLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: "PORTAL_REFERRAL_SUBMITTED",
        entityType: "Customer",
        entityId: ctx.customerId,
        details: parsed.data,
      },
    });

    return { success: true };
  } catch (error) {
    console.error("Submit customer referral error:", error);
    return { error: "Failed to submit referral. Please try again." };
  }
}
