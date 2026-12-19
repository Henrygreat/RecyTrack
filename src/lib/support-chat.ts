import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export type SupportThreadStatus = "OPEN" | "RESOLVED";
export type SupportSenderType = "CUSTOMER" | "STAFF";

export interface SupportThread {
  id: string;
  organizationId: string;
  customerId: string;
  customerName: string;
  startedByUserId: string;
  startedByName: string;
  startedByEmail: string | null;
  category: string;
  subject: string;
  status: SupportThreadStatus;
  unreadByStaff: number;
  unreadByCustomer: number;
  lastMessagePreview: string;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  threadId: string;
  organizationId: string;
  senderType: SupportSenderType;
  senderUserId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

let supportTablesReadyPromise: Promise<boolean> | null = null;

export async function ensureSupportChatTables(): Promise<boolean> {
  if (!supportTablesReadyPromise) {
    supportTablesReadyPromise = (async () => {
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "_recytrack_support_threads" (
            "id" TEXT PRIMARY KEY,
            "organizationId" TEXT NOT NULL,
            "customerId" TEXT NOT NULL,
            "customerName" TEXT NOT NULL,
            "startedByUserId" TEXT NOT NULL,
            "startedByName" TEXT NOT NULL,
            "startedByEmail" TEXT,
            "category" TEXT NOT NULL DEFAULT 'Live Portal Support',
            "subject" TEXT NOT NULL,
            "status" TEXT NOT NULL DEFAULT 'OPEN',
            "unreadByStaff" INTEGER NOT NULL DEFAULT 0,
            "unreadByCustomer" INTEGER NOT NULL DEFAULT 0,
            "lastMessagePreview" TEXT NOT NULL DEFAULT '',
            "lastMessageAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "_recytrack_support_threads_org_last_idx"
          ON "_recytrack_support_threads" ("organizationId", "lastMessageAt" DESC)
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "_recytrack_support_threads_customer_idx"
          ON "_recytrack_support_threads" ("organizationId", "customerId", "lastMessageAt" DESC)
        `);
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "_recytrack_support_messages" (
            "id" TEXT PRIMARY KEY,
            "threadId" TEXT NOT NULL REFERENCES "_recytrack_support_threads"("id") ON DELETE CASCADE,
            "organizationId" TEXT NOT NULL,
            "senderType" TEXT NOT NULL,
            "senderUserId" TEXT NOT NULL,
            "senderName" TEXT NOT NULL,
            "body" TEXT NOT NULL,
            "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "_recytrack_support_messages_thread_idx"
          ON "_recytrack_support_messages" ("threadId", "createdAt" ASC)
        `);
        return true;
      } catch (error) {
        console.error("Failed to initialize support chat tables:", error);
        supportTablesReadyPromise = null;
        return false;
      }
    })();
  }
  return supportTablesReadyPromise;
}

interface RawThreadRow {
  id: string;
  organizationId: string;
  customerId: string;
  customerName: string;
  startedByUserId: string;
  startedByName: string;
  startedByEmail: string | null;
  category: string;
  subject: string;
  status: string;
  unreadByStaff: number;
  unreadByCustomer: number;
  lastMessagePreview: string;
  lastMessageAt: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

interface RawMessageRow {
  id: string;
  threadId: string;
  organizationId: string;
  senderType: string;
  senderUserId: string;
  senderName: string;
  body: string;
  createdAt: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapThread(row: RawThreadRow): SupportThread {
  return {
    id: row.id,
    organizationId: row.organizationId,
    customerId: row.customerId,
    customerName: row.customerName,
    startedByUserId: row.startedByUserId,
    startedByName: row.startedByName,
    startedByEmail: row.startedByEmail,
    category: row.category,
    subject: row.subject,
    status: row.status === "RESOLVED" ? "RESOLVED" : "OPEN",
    unreadByStaff: Number(row.unreadByStaff || 0),
    unreadByCustomer: Number(row.unreadByCustomer || 0),
    lastMessagePreview: row.lastMessagePreview || "",
    lastMessageAt: toIso(row.lastMessageAt),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapMessage(row: RawMessageRow): SupportMessage {
  return {
    id: row.id,
    threadId: row.threadId,
    organizationId: row.organizationId,
    senderType: row.senderType === "STAFF" ? "STAFF" : "CUSTOMER",
    senderUserId: row.senderUserId,
    senderName: row.senderName,
    body: row.body,
    createdAt: toIso(row.createdAt),
  };
}

function makePreview(body: string): string {
  const clean = body.replace(/\s+/g, " ").trim();
  return clean.length > 140 ? `${clean.slice(0, 137)}...` : clean;
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}

export async function listCustomerSupportThreads(
  organizationId: string,
  customerId: string
): Promise<SupportThread[]> {
  const ready = await ensureSupportChatTables();
  if (!ready) return [];

  const rows = await prisma.$queryRaw<RawThreadRow[]>`
    SELECT *
    FROM "_recytrack_support_threads"
    WHERE "organizationId" = ${organizationId}
      AND "customerId" = ${customerId}
    ORDER BY "lastMessageAt" DESC
    LIMIT 50
  `;
  return rows.map(mapThread);
}

export async function listOrgSupportThreads(
  organizationId: string,
  status?: "OPEN" | "RESOLVED" | "ALL"
): Promise<SupportThread[]> {
  const ready = await ensureSupportChatTables();
  if (!ready) return [];

  if (status === "OPEN" || status === "RESOLVED") {
    const rows = await prisma.$queryRaw<RawThreadRow[]>`
      SELECT *
      FROM "_recytrack_support_threads"
      WHERE "organizationId" = ${organizationId}
        AND "status" = ${status}
      ORDER BY "lastMessageAt" DESC
      LIMIT 100
    `;
    return rows.map(mapThread);
  }

  const rows = await prisma.$queryRaw<RawThreadRow[]>`
    SELECT *
    FROM "_recytrack_support_threads"
    WHERE "organizationId" = ${organizationId}
    ORDER BY "lastMessageAt" DESC
    LIMIT 100
  `;
  return rows.map(mapThread);
}

export async function getSupportThreadForCustomer(
  threadId: string,
  organizationId: string,
  customerId: string
): Promise<SupportThread | null> {
  const ready = await ensureSupportChatTables();
  if (!ready) return null;

  const rows = await prisma.$queryRaw<RawThreadRow[]>`
    SELECT *
    FROM "_recytrack_support_threads"
    WHERE "id" = ${threadId}
      AND "organizationId" = ${organizationId}
      AND "customerId" = ${customerId}
    LIMIT 1
  `;
  return rows.length ? mapThread(rows[0]) : null;
}

export async function getSupportThreadForOrg(
  threadId: string,
  organizationId: string
): Promise<SupportThread | null> {
  const ready = await ensureSupportChatTables();
  if (!ready) return null;

  const rows = await prisma.$queryRaw<RawThreadRow[]>`
    SELECT *
    FROM "_recytrack_support_threads"
    WHERE "id" = ${threadId}
      AND "organizationId" = ${organizationId}
    LIMIT 1
  `;
  return rows.length ? mapThread(rows[0]) : null;
}

export async function listThreadMessages(
  threadId: string,
  organizationId: string
): Promise<SupportMessage[]> {
  const ready = await ensureSupportChatTables();
  if (!ready) return [];

  const rows = await prisma.$queryRaw<RawMessageRow[]>`
    SELECT *
    FROM "_recytrack_support_messages"
    WHERE "threadId" = ${threadId}
      AND "organizationId" = ${organizationId}
    ORDER BY "createdAt" ASC
    LIMIT 200
  `;
  return rows.map(mapMessage);
}

export async function createSupportThreadWithMessage(params: {
  organizationId: string;
  customerId: string;
  customerName: string;
  userId: string;
  senderName: string;
  senderEmail?: string | null;
  category?: string;
  subject?: string;
  body: string;
}): Promise<{ thread: SupportThread; message: SupportMessage }> {
  const ready = await ensureSupportChatTables();
  if (!ready) {
    throw new Error("Support chat storage is unavailable");
  }

  const threadId = newId("thr");
  const messageId = newId("msg");
  const trimmedBody = params.body.trim();
  const preview = makePreview(trimmedBody);
  const cleanCategory = (params.category || "Live Portal Support").trim().slice(0, 60);
  const cleanSubject =
    (params.subject || "").trim().slice(0, 150) ||
    (preview.length > 60 ? `${preview.slice(0, 57)}...` : preview) ||
    "Support Conversation";

  await prisma.$executeRaw`
    INSERT INTO "_recytrack_support_threads" (
      "id", "organizationId", "customerId", "customerName",
      "startedByUserId", "startedByName", "startedByEmail",
      "category", "subject", "status",
      "unreadByStaff", "unreadByCustomer",
      "lastMessagePreview", "lastMessageAt", "createdAt", "updatedAt"
    )
    VALUES (
      ${threadId}, ${params.organizationId}, ${params.customerId}, ${params.customerName},
      ${params.userId}, ${params.senderName}, ${params.senderEmail || null},
      ${cleanCategory}, ${cleanSubject}, 'OPEN',
      1, 0,
      ${preview}, NOW(), NOW(), NOW()
    )
  `;

  await prisma.$executeRaw`
    INSERT INTO "_recytrack_support_messages" (
      "id", "threadId", "organizationId", "senderType",
      "senderUserId", "senderName", "body", "createdAt"
    )
    VALUES (
      ${messageId}, ${threadId}, ${params.organizationId}, 'CUSTOMER',
      ${params.userId}, ${params.senderName}, ${trimmedBody}, NOW()
    )
  `;

  const [threadRows, msgRows] = await Promise.all([
    prisma.$queryRaw<RawThreadRow[]>`
      SELECT * FROM "_recytrack_support_threads" WHERE "id" = ${threadId} LIMIT 1
    `,
    prisma.$queryRaw<RawMessageRow[]>`
      SELECT * FROM "_recytrack_support_messages" WHERE "id" = ${messageId} LIMIT 1
    `,
  ]);

  return {
    thread: mapThread(threadRows[0]),
    message: mapMessage(msgRows[0]),
  };
}

export async function appendSupportMessage(params: {
  threadId: string;
  organizationId: string;
  senderType: SupportSenderType;
  senderUserId: string;
  senderName: string;
  body: string;
}): Promise<{ thread: SupportThread; message: SupportMessage }> {
  const ready = await ensureSupportChatTables();
  if (!ready) {
    throw new Error("Support chat storage is unavailable");
  }

  const messageId = newId("msg");
  const trimmedBody = params.body.trim();
  const preview = makePreview(trimmedBody);

  await prisma.$executeRaw`
    INSERT INTO "_recytrack_support_messages" (
      "id", "threadId", "organizationId", "senderType",
      "senderUserId", "senderName", "body", "createdAt"
    )
    VALUES (
      ${messageId}, ${params.threadId}, ${params.organizationId}, ${params.senderType},
      ${params.senderUserId}, ${params.senderName}, ${trimmedBody}, NOW()
    )
  `;

  if (params.senderType === "CUSTOMER") {
    await prisma.$executeRaw`
      UPDATE "_recytrack_support_threads"
      SET "status" = 'OPEN',
          "unreadByStaff" = "unreadByStaff" + 1,
          "unreadByCustomer" = 0,
          "lastMessagePreview" = ${preview},
          "lastMessageAt" = NOW(),
          "updatedAt" = NOW()
      WHERE "id" = ${params.threadId}
        AND "organizationId" = ${params.organizationId}
    `;
  } else {
    await prisma.$executeRaw`
      UPDATE "_recytrack_support_threads"
      SET "unreadByCustomer" = "unreadByCustomer" + 1,
          "unreadByStaff" = 0,
          "lastMessagePreview" = ${preview},
          "lastMessageAt" = NOW(),
          "updatedAt" = NOW()
      WHERE "id" = ${params.threadId}
        AND "organizationId" = ${params.organizationId}
    `;
  }

  const [threadRows, msgRows] = await Promise.all([
    prisma.$queryRaw<RawThreadRow[]>`
      SELECT * FROM "_recytrack_support_threads" WHERE "id" = ${params.threadId} LIMIT 1
    `,
    prisma.$queryRaw<RawMessageRow[]>`
      SELECT * FROM "_recytrack_support_messages" WHERE "id" = ${messageId} LIMIT 1
    `,
  ]);

  return {
    thread: mapThread(threadRows[0]),
    message: mapMessage(msgRows[0]),
  };
}

export async function markThreadReadByCustomer(
  threadId: string,
  organizationId: string,
  customerId: string
): Promise<void> {
  const ready = await ensureSupportChatTables();
  if (!ready) return;

  await prisma.$executeRaw`
    UPDATE "_recytrack_support_threads"
    SET "unreadByCustomer" = 0
    WHERE "id" = ${threadId}
      AND "organizationId" = ${organizationId}
      AND "customerId" = ${customerId}
      AND "unreadByCustomer" > 0
  `;
}

export async function markThreadReadByStaff(
  threadId: string,
  organizationId: string
): Promise<void> {
  const ready = await ensureSupportChatTables();
  if (!ready) return;

  await prisma.$executeRaw`
    UPDATE "_recytrack_support_threads"
    SET "unreadByStaff" = 0
    WHERE "id" = ${threadId}
      AND "organizationId" = ${organizationId}
      AND "unreadByStaff" > 0
  `;
}

export async function updateSupportThreadStatus(
  threadId: string,
  organizationId: string,
  status: SupportThreadStatus
): Promise<SupportThread | null> {
  const ready = await ensureSupportChatTables();
  if (!ready) return null;

  await prisma.$executeRaw`
    UPDATE "_recytrack_support_threads"
    SET "status" = ${status},
        "updatedAt" = NOW()
    WHERE "id" = ${threadId}
      AND "organizationId" = ${organizationId}
  `;

  return getSupportThreadForOrg(threadId, organizationId);
}
