import { requireMember, STAFF_ROLES } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { InspectionForm } from "../components/inspection-form";

const INSPECTION_PRIORITY_STATUSES = new Set([
  "RECEIVED",
  "INSPECTION",
  "COLLECTED",
  "EXPECTED",
  "QUARANTINED",
  "PROCESSING",
  "DATA_ERASURE",
  "READY",
]);

export default async function NewInspectionPage({
  searchParams,
}: {
  searchParams: Promise<{ assetId?: string; asset?: string }>;
}) {
  const { organizationId } = await requireMember(undefined, STAFF_ROLES);
  const params = await searchParams;
  const requestedAssetId = params.assetId || params.asset;

  const assetSelect = {
    id: true,
    assetTag: true,
    manufacturer: true,
    model: true,
    category: true,
    serialNumber: true,
    status: true,
  } as const;

  // Load organization assets across all statuses (not just RECEIVED/INSPECTION)
  // and explicitly load the requested assetId if provided so preselection never fails.
  const [recentAssets, preselectedRecord, templates] = await Promise.all([
    prisma.asset.findMany({
      where: { organizationId },
      select: assetSelect,
      orderBy: [{ updatedAt: "desc" }, { assetTag: "asc" }],
      take: 250,
    }),
    requestedAssetId
      ? prisma.asset.findFirst({
          where: { id: requestedAssetId, organizationId },
          select: assetSelect,
        })
      : Promise.resolve(null),
    prisma.inspectionTemplate.findMany({
      where: { organizationId, isActive: true },
      select: {
        id: true,
        name: true,
        category: true,
        version: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  // Sort active/inspectable assets to the top while keeping all org assets selectable
  const sortedAssets = [...recentAssets].sort((a, b) => {
    const aPriority = INSPECTION_PRIORITY_STATUSES.has(a.status) ? 0 : 1;
    const bPriority = INSPECTION_PRIORITY_STATUSES.has(b.status) ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return a.assetTag.localeCompare(b.assetTag);
  });

  // Ensure explicitly requested assetId is always present in the list
  const assets =
    preselectedRecord && !sortedAssets.some((a) => a.id === preselectedRecord.id)
      ? [preselectedRecord, ...sortedAssets]
      : sortedAssets;

  return (
    <>
      <PageHeader
        title="New Inspection"
        description="Create a new asset inspection"
        backHref="/dashboard/inspections"
      />

      <Card className="max-w-3xl">
        <CardContent className="pt-6">
          <InspectionForm
            assets={assets}
            templates={templates}
            preselectedAssetId={preselectedRecord?.id}
          />
        </CardContent>
      </Card>
    </>
  );
}
