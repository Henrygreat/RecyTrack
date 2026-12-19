import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireMember, STAFF_ROLES } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { StorageMediaForm } from "../../components/storage-media-form";

export default async function EditStorageMediaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { organizationId } = await requireMember(undefined, STAFF_ROLES);
  const { id } = await params;

  const [media, warehouseLocations] = await Promise.all([
    prisma.storageMedia.findFirst({
      where: { id, organizationId },
      include: {
        asset: {
          select: {
            id: true,
            assetTag: true,
            category: true,
            manufacturer: true,
            model: true,
            serialNumber: true,
            customer: {
              select: { id: true, name: true, reference: true },
            },
          },
        },
      },
    }),
    prisma.warehouseLocation.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
  ]);

  if (!media) {
    notFound();
  }

  return (
    <>
      <Link
        href={`/dashboard/destruction/media/${media.id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
      >
        <ChevronLeft className="h-4 w-4" />
        Back to Media Details
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">
          Edit Storage Media — <span className="font-mono">{media.reference}</span>
        </h1>
        <p className="text-sm text-slate-500">
          Parent Asset:{" "}
          <Link
            href={`/dashboard/assets/${media.asset.id}`}
            className="font-mono text-teal-600 hover:underline"
          >
            {media.asset.assetTag}
          </Link>
          {media.asset.customer ? ` (${media.asset.customer.name})` : ""}
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Media Details</CardTitle>
        </CardHeader>
        <CardContent>
          <StorageMediaForm
            assets={[media.asset]}
            warehouseLocations={warehouseLocations}
            initialData={{
              id: media.id,
              assetId: media.assetId,
              mediaType: media.mediaType,
              manufacturer: media.manufacturer,
              model: media.model,
              serialNumber: media.serialNumber,
              capacity: media.capacity,
              interface: media.interface,
              isDataBearing: media.isDataBearing,
              containsSensitiveData: media.containsSensitiveData,
              dataClassification: media.dataClassification,
              isRemovable: media.isRemovable,
              warehouseLocationId: media.warehouseLocationId,
              binLocation: media.binLocation,
              notes: media.notes,
            }}
            mode="edit"
          />
        </CardContent>
      </Card>
    </>
  );
}
