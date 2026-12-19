"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/access";
import { saveUserDashboardShortcuts } from "@/lib/dashboard-shortcuts";

export interface SaveDashboardShortcutsResult {
  success: boolean;
  shortcuts: string[];
  error?: string;
}

export async function saveDashboardShortcuts(
  shortcutIds: string[]
): Promise<SaveDashboardShortcutsResult> {
  const { userId, organizationId, membership } = await requireMember();

  if (!Array.isArray(shortcutIds)) {
    return {
      success: false,
      shortcuts: [],
      error: "Invalid shortcuts list.",
    };
  }

  const result = await saveUserDashboardShortcuts(
    userId,
    organizationId,
    membership.role,
    shortcutIds
  );

  if (result.success) {
    revalidatePath("/dashboard");
  }

  return result;
}
