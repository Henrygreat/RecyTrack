import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { NotificationsClient } from "./notifications-client";

export default async function PortalNotificationsPage() {
  const ctx = await requireCustomerAccess();

  const notifications = await prisma.notification.findMany({
    where: {
      organizationId: ctx.organizationId,
      userId: ctx.userId,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <NotificationsClient
      notifications={notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        isRead: n.isRead,
        actionUrl: n.actionUrl,
        createdAt: n.createdAt.toISOString(),
      }))}
    />
  );
}
