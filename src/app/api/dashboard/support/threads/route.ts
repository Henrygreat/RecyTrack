import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ACTIVE_ORG_COOKIE, MANAGEMENT_ROLES } from "@/lib/access";
import {
  appendSupportMessage,
  getSupportThreadForOrg,
  listOrgSupportThreads,
  listThreadMessages,
  markThreadReadByStaff,
  updateSupportThreadStatus,
} from "@/lib/support-chat";

async function getStaffSession() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const cookieStore = await cookies();
  const preferredOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value || undefined;

  let membership = null;
  if (preferredOrgId) {
    membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId: preferredOrgId,
        isActive: true,
        role: { in: MANAGEMENT_ROLES },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });
  }

  if (!membership) {
    membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        isActive: true,
        role: { in: MANAGEMENT_ROLES },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { id: "asc" },
    });
  }

  if (!membership) {
    return {
      error: NextResponse.json(
        { error: "You do not have permission to manage support chat" },
        { status: 403 }
      ),
    };
  }

  return {
    userId: membership.user.id,
    userName: membership.user.name || membership.user.email || "Support Team",
    organizationId: membership.organizationId,
    role: membership.role,
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await getStaffSession();
    if ("error" in ctx) return ctx.error;

    const statusParam = request.nextUrl.searchParams.get("status")?.toUpperCase();
    const statusFilter =
      statusParam === "OPEN" || statusParam === "RESOLVED" ? statusParam : "ALL";
    const threadId = request.nextUrl.searchParams.get("threadId")?.trim() || null;

    let activeThread = null;
    let messages = null;

    if (threadId) {
      activeThread = await getSupportThreadForOrg(threadId, ctx.organizationId);
      if (activeThread) {
        await markThreadReadByStaff(threadId, ctx.organizationId);
        activeThread = { ...activeThread, unreadByStaff: 0 };
        messages = await listThreadMessages(threadId, ctx.organizationId);
      }
    }

    const threads = await listOrgSupportThreads(ctx.organizationId, statusFilter);
    const unreadTotal = threads.reduce((sum, t) => sum + t.unreadByStaff, 0);

    return NextResponse.json({
      threads,
      activeThread,
      messages: messages ?? [],
      unreadTotal,
    });
  } catch (error) {
    console.error("GET /api/dashboard/support/threads error:", error);
    return NextResponse.json(
      { error: "Unable to load support inbox." },
      { status: 500 }
    );
  }
}

const staffActionSchema = z.union([
  z.object({
    threadId: z.string().trim().min(1),
    action: z.enum(["resolve", "reopen"]),
  }),
  z.object({
    threadId: z.string().trim().min(1),
    message: z
      .string()
      .trim()
      .min(1, "Please enter a reply")
      .max(2000, "Reply must be 2,000 characters or fewer"),
  }),
]);

export async function POST(request: NextRequest) {
  try {
    const ctx = await getStaffSession();
    if ("error" in ctx) return ctx.error;

    const json = await request.json().catch(() => null);
    const parsed = staffActionSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 }
      );
    }

    const existing = await getSupportThreadForOrg(
      parsed.data.threadId,
      ctx.organizationId
    );
    if (!existing) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    if ("action" in parsed.data) {
      const nextStatus = parsed.data.action === "resolve" ? "RESOLVED" : "OPEN";
      const updated = await updateSupportThreadStatus(
        existing.id,
        ctx.organizationId,
        nextStatus
      );
      const threads = await listOrgSupportThreads(ctx.organizationId, "ALL");
      return NextResponse.json({ thread: updated, threads });
    }

    const appended = await appendSupportMessage({
      threadId: existing.id,
      organizationId: ctx.organizationId,
      senderType: "STAFF",
      senderUserId: ctx.userId,
      senderName: ctx.userName,
      body: parsed.data.message,
    });

    // Notify customer portal user(s) that support replied
    try {
      const customerUsers = await prisma.customerAccess.findMany({
        where: {
          customerId: existing.customerId,
          organizationId: ctx.organizationId,
        },
        select: { userId: true },
      });

      const recipientIds = new Set<string>([existing.startedByUserId]);
      for (const cu of customerUsers) {
        recipientIds.add(cu.userId);
      }

      if (recipientIds.size > 0) {
        await prisma.notification.createMany({
          data: Array.from(recipientIds).map((uid) => ({
            organizationId: ctx.organizationId,
            userId: uid,
            type: "SYSTEM",
            title: `Support Reply: ${existing.subject}`,
            message: `${ctx.userName}: ${appended.thread.lastMessagePreview}`,
            entityType: "SupportThread",
            entityId: existing.id,
            actionUrl: "/portal/help",
          })),
        });
      }

      await prisma.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action: "SUPPORT_CHAT_REPLY",
          entityType: "SupportThread",
          entityId: existing.id,
          details: { customerId: existing.customerId, subject: existing.subject },
        },
      });
    } catch (notifyErr) {
      console.error("Customer support reply notification warning:", notifyErr);
    }

    const messages = await listThreadMessages(existing.id, ctx.organizationId);
    const threads = await listOrgSupportThreads(ctx.organizationId, "ALL");

    return NextResponse.json({
      thread: appended.thread,
      message: appended.message,
      messages,
      threads,
    });
  } catch (error) {
    console.error("POST /api/dashboard/support/threads error:", error);
    return NextResponse.json(
      { error: "Could not send reply. Please try again." },
      { status: 500 }
    );
  }
}
