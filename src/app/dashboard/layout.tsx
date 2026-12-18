import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { requireMember, getUserOrganizations } from "@/lib/access";
import { AppShell } from "@/components/layout";
import { prisma } from "@/lib/prisma";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId, membership } = await requireMember();

  const [user, organizations] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    }),
    getUserOrganizations(userId),
  ]);

  if (!user) {
    redirect("/login");
  }

  async function handleSignOut() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <AppShell
      organizationId={membership.organizationId}
      organizationName={membership.organization.name}
      organizations={organizations}
      userName={user.name}
      userEmail={user.email}
      userRole={membership.role}
      onSignOut={handleSignOut}
    >
      {children}
    </AppShell>
  );
}
