"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ACTIVE_ORG_COOKIE } from "@/lib/access";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

export async function switchActiveOrganization(
  organizationId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Unauthorized" };
    }

    if (!organizationId) {
      return { success: false, error: "Organization ID is required" };
    }

    const membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId,
        isActive: true,
      },
      select: { id: true, organizationId: true },
    });

    if (!membership) {
      return {
        success: false,
        error: "You do not have active access to that organization",
      };
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_ORG_COOKIE, membership.organizationId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    revalidatePath("/dashboard", "layout");
    return { success: true };
  } catch (error) {
    console.error("Switch organization error:", error);
    return { success: false, error: "Failed to switch organization" };
  }
}
