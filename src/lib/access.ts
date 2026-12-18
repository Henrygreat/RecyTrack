import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ACTIVE_ORG_COOKIE = "recytrack_active_org";

export interface UserOrganizationSummary {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: Role;
}

async function getPreferredOrganizationId(): Promise<string | undefined> {
  try {
    const cookieStore = await cookies();
    return cookieStore.get(ACTIVE_ORG_COOKIE)?.value || undefined;
  } catch {
    return undefined;
  }
}

export async function requireMember(organizationId?: string, allowedRoles?: Role[]) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const preferredOrgId = organizationId || (await getPreferredOrganizationId());
  const roleFilter = allowedRoles ? { role: { in: allowedRoles } } : {};

  let membership = null;

  // Prefer explicitly requested or cookie-selected active organisation
  if (preferredOrgId) {
    membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId: preferredOrgId,
        isActive: true,
        ...roleFilter,
      },
      include: { organization: true },
    });
  }

  // Fallback to first active membership if no explicit org was requested
  if (!membership && !organizationId) {
    membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        isActive: true,
        ...roleFilter,
      },
      include: { organization: true },
      orderBy: { id: "asc" },
    });
  }

  if (!membership) redirect("/no-access");

  return {
    userId: session.user.id,
    membership,
    organizationId: membership.organizationId,
  };
}

export async function getUserOrganizations(
  userId: string
): Promise<UserOrganizationSummary[]> {
  const memberships = await prisma.membership.findMany({
    where: {
      userId,
      isActive: true,
    },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
    orderBy: [{ organization: { name: "asc" } }, { id: "asc" }],
  });

  return memberships.map((m) => ({
    organizationId: m.organization.id,
    organizationName: m.organization.name,
    organizationSlug: m.organization.slug,
    role: m.role,
  }));
}

export const STAFF_ROLES: Role[] = ["OWNER", "ADMIN", "OPERATIONS", "WAREHOUSE"];
export const MANAGEMENT_ROLES: Role[] = ["OWNER", "ADMIN", "OPERATIONS"];
