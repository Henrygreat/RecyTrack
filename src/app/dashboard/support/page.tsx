import { MANAGEMENT_ROLES, requireMember } from "@/lib/access";
import {
  listOrgSupportThreads,
  listThreadMessages,
  markThreadReadByStaff,
} from "@/lib/support-chat";
import { SupportInboxClient } from "./support-inbox-client";

interface SupportPageProps {
  searchParams: Promise<{ thread?: string }>;
}

export default async function DashboardSupportPage({
  searchParams,
}: SupportPageProps) {
  const { organizationId } = await requireMember(undefined, MANAGEMENT_ROLES);
  const params = await searchParams;
  const requestedThreadId = params.thread?.trim() || null;

  const threads = await listOrgSupportThreads(organizationId, "ALL");

  const initialThreadId =
    (requestedThreadId && threads.some((t) => t.id === requestedThreadId)
      ? requestedThreadId
      : threads.find((t) => t.status === "OPEN")?.id ?? threads[0]?.id) ?? null;

  let initialMessages: Awaited<ReturnType<typeof listThreadMessages>> = [];
  if (initialThreadId) {
    await markThreadReadByStaff(initialThreadId, organizationId);
    initialMessages = await listThreadMessages(initialThreadId, organizationId);
  }

  const normalizedThreads = threads.map((t) =>
    t.id === initialThreadId ? { ...t, unreadByStaff: 0 } : t
  );

  return (
    <SupportInboxClient
      initialThreads={normalizedThreads}
      initialThreadId={initialThreadId}
      initialMessages={initialMessages}
    />
  );
}
