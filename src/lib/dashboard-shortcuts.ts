import { prisma } from "@/lib/prisma";
import { sanitizeShortcutIds } from "@/lib/dashboard-navigation";

let shortcutsTableReadyPromise: Promise<boolean> | null = null;

async function ensureShortcutsTable(): Promise<boolean> {
  if (!shortcutsTableReadyPromise) {
    shortcutsTableReadyPromise = (async () => {
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "_recytrack_user_shortcuts" (
            "userId" TEXT NOT NULL,
            "organizationId" TEXT NOT NULL,
            "shortcuts" JSONB NOT NULL DEFAULT '[]'::jsonb,
            "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY ("userId", "organizationId")
          )
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "_recytrack_user_shortcuts_org_idx"
          ON "_recytrack_user_shortcuts" ("organizationId")
        `);
        return true;
      } catch (error) {
        console.error("Failed to initialize _recytrack_user_shortcuts table:", error);
        shortcutsTableReadyPromise = null;
        return false;
      }
    })();
  }
  return shortcutsTableReadyPromise;
}

interface ShortcutRow {
  shortcuts: unknown;
}

/**
 * Load saved shortcut IDs for a specific (userId, organizationId),
 * filtering out any modules the user no longer has permission to access.
 */
export async function getUserDashboardShortcuts(
  userId: string,
  organizationId: string,
  role: string
): Promise<string[]> {
  const ready = await ensureShortcutsTable();
  if (!ready) return [];

  try {
    const rows = await prisma.$queryRaw<ShortcutRow[]>`
      SELECT "shortcuts"
      FROM "_recytrack_user_shortcuts"
      WHERE "userId" = ${userId} AND "organizationId" = ${organizationId}
      LIMIT 1
    `;

    if (!rows.length) return [];

    const raw = rows[0].shortcuts;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return sanitizeShortcutIds(parsed, role);
  } catch (error) {
    console.error("Failed to read user dashboard shortcuts:", error);
    return [];
  }
}

/**
 * Persist ordered shortcut IDs for a specific (userId, organizationId).
 * Strictly deduplicates and enforces module permissions for `role`.
 */
export async function saveUserDashboardShortcuts(
  userId: string,
  organizationId: string,
  role: string,
  rawShortcutIds: unknown
): Promise<{ success: boolean; shortcuts: string[]; error?: string }> {
  const sanitized = sanitizeShortcutIds(rawShortcutIds, role);
  const ready = await ensureShortcutsTable();
  if (!ready) {
    return {
      success: false,
      shortcuts: sanitized,
      error: "Unable to connect to shortcuts storage.",
    };
  }

  try {
    const payload = JSON.stringify(sanitized);
    await prisma.$executeRaw`
      INSERT INTO "_recytrack_user_shortcuts" ("userId", "organizationId", "shortcuts", "updatedAt")
      VALUES (${userId}, ${organizationId}, ${payload}::jsonb, NOW())
      ON CONFLICT ("userId", "organizationId")
      DO UPDATE SET "shortcuts" = ${payload}::jsonb, "updatedAt" = NOW()
    `;
    return { success: true, shortcuts: sanitized };
  } catch (error) {
    console.error("Failed to save user dashboard shortcuts:", error);
    return {
      success: false,
      shortcuts: sanitized,
      error: "Failed to save shortcuts. Please try again.",
    };
  }
}
