import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  appendSupportMessage,
  createSupportThreadWithMessage,
  getSupportThreadForCustomer,
  listCustomerSupportThreads,
  listThreadMessages,
  markThreadReadByCustomer,
} from "@/lib/support-chat";

async function getPortalCustomerSession() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const access = await prisma.customerAccess.findFirst({
    where: {
      userId: session.user.id,
      customer: { status: "ACTIVE" },
    },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          organizationId: true,
        },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  if (!access) {
    return { error: NextResponse.json({ error: "No customer portal access" }, { status: 403 }) };
  }

  return {
    userId: access.user.id,
    userName: access.user.name || access.user.email || "Portal User",
    userEmail: access.user.email,
    customerId: access.customer.id,
    customerName: access.customer.name,
    organizationId: access.customer.organizationId,
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await getPortalCustomerSession();
    if ("error" in ctx) return ctx.error;

    const threadId = request.nextUrl.searchParams.get("threadId")?.trim() || null;

    let activeThread = null;
    let messages = null;

    if (threadId) {
      activeThread = await getSupportThreadForCustomer(
        threadId,
        ctx.organizationId,
        ctx.customerId
      );
      if (activeThread) {
        await markThreadReadByCustomer(threadId, ctx.organizationId, ctx.customerId);
        activeThread = { ...activeThread, unreadByCustomer: 0 };
        messages = await listThreadMessages(threadId, ctx.organizationId);
      }
    }

    const threads = await listCustomerSupportThreads(ctx.organizationId, ctx.customerId);
    const unreadTotal = threads.reduce((sum, t) => sum + t.unreadByCustomer, 0);

    return NextResponse.json({
      threads,
      activeThread,
      messages: messages ?? [],
      unreadTotal,
    });
  } catch (error) {
    console.error("GET /api/portal/support/threads error:", error);
    return NextResponse.json(
      { error: "Unable to load support conversations." },
      { status: 500 }
    );
  }
}

const postMessageSchema = z.object({
  threadId: z.string().trim().min(1).optional(),
  category: z.string().trim().max(60).optional(),
  subject: z.string().trim().max(150).optional(),
  message: z
    .string()
    .trim()
    .min(1, "Please enter a message")
    .max(2000, "Message must be 2,000 characters or fewer"),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await getPortalCustomerSession();
    if ("error" in ctx) return ctx.error;

    const json = await request.json().catch(() => null);
    const parsed = postMessageSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid message payload" },
        { status: 400 }
      );
    }

    const { threadId, category, subject, message } = parsed.data;
    let resultThread;
    let resultMessage;

    if (threadId) {
      const existing = await getSupportThreadForCustomer(
        threadId,
        ctx.organizationId,
        ctx.customerId
      );
      if (!existing) {
        return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
      }
      const appended = await appendSupportMessage({
        threadId: existing.id,
        organizationId: ctx.organizationId,
        senderType: "CUSTOMER",
        senderUserId: ctx.userId,
        senderName: ctx.userName,
        body: message,
      });
      resultThread = appended.thread;
      resultMessage = appended.message;
    } else {
      const created = await createSupportThreadWithMessage({
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        customerName: ctx.customerName,
        userId: ctx.userId,
        senderName: ctx.userName,
        senderEmail: ctx.userEmail,
        category: category || "Live Portal Support",
        subject: subject || undefined,
        body: message,
      });
      resultThread = created.thread;
      resultMessage = created.message;
    }

    // Notify organisation admins & operations staff so they can open & reply directly
    try {
      const staffMembers = await prisma.membership.findMany({
        where: {
          organizationId: ctx.organizationId,
          isActive: true,
          role: { in: ["OWNER", "ADMIN", "OPERATIONS"] },
        },
        select: { userId: true },
      });

      if (staffMembers.length > 0) {
        await prisma.notification.createMany({
          data: staffMembers.map((m) => ({
            organizationId: ctx.organizationId,
            userId: m.userId,
            type: "CUSTOMER_REQUEST",
            title: `Support Chat: ${resultThread.subject}`,
            message: `${ctx.customerName} (${ctx.userName}): ${resultThread.lastMessagePreview}`,
            entityType: "SupportThread",
            entityId: resultThread.id,
            actionUrl: `/dashboard/support?thread=${encodeURIComponent(resultThread.id)}`,
          })),
        });
      }

      await prisma.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          action: "PORTAL_SUPPORT_MESSAGE",
          entityType: "SupportThread",
          entityId: resultThread.id,
          details: {
            customerId: ctx.customerId,
            subject: resultThread.subject,
            category: resultThread.category,
          },
        },
      });
    } catch (notifyErr) {
      console.error("Support chat notification warning:", notifyErr);
    }

    const messages = await listThreadMessages(resultThread.id, ctx.organizationId);
    const threads = await listCustomerSupportThreads(ctx.organizationId, ctx.customerId);

    return NextResponse.json({
      thread: resultThread,
      message: resultMessage,
      messages,
      threads,
    });
  } catch (error) {
    console.error("POST /api/portal/support/threads error:", error);
    return NextResponse.json(
      { error: "Could not send message. Please try again." },
      { status: 500 }
    );
  }
}
