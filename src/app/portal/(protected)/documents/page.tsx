import { requireCustomerAccess } from "@/lib/portal-access";
import { prisma } from "@/lib/prisma";
import { DocumentsHubClient } from "./documents-hub-client";

export default async function PortalDocumentsPage() {
  const ctx = await requireCustomerAccess();

  const siteFilter = ctx.authorizedSiteIds
    ? { siteId: { in: ctx.authorizedSiteIds } }
    : {};

  const [certificates, collections, orgDocuments] = await Promise.all([
    prisma.certificate.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        status: { in: ["ISSUED", "REVOKED", "SUPERSEDED"] },
      },
      orderBy: { issueDate: "desc" },
      select: {
        id: true,
        certificateNumber: true,
        certificateType: true,
        status: true,
        issueDate: true,
        totalMediaCount: true,
        verificationToken: true,
      },
    }),
    prisma.collection.findMany({
      where: {
        organizationId: ctx.organizationId,
        customerId: ctx.customerId,
        status: { in: ["COLLECTED", "RECEIVED", "COMPLETED"] },
        ...siteFilter,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        reference: true,
        status: true,
        collectedAt: true,
        scheduledDate: true,
        address: true,
        postcode: true,
        actualItemCount: true,
        itemEstimate: true,
        signatureName: true,
        site: { select: { name: true } },
        _count: { select: { assets: true } },
      },
    }),
    prisma.document.findMany({
      where: {
        organizationId: ctx.organizationId,
        status: "ACTIVE",
        isCurrentVersion: true,
        isRestricted: false,
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        reference: true,
        title: true,
        description: true,
        category: true,
        fileName: true,
        fileUrl: true,
        version: true,
        effectiveDate: true,
        updatedAt: true,
      },
    }),
  ]);

  return (
    <DocumentsHubClient
      certificates={certificates.map((c) => ({
        id: c.id,
        certificateNumber: c.certificateNumber,
        certificateType: c.certificateType,
        status: c.status,
        issueDate: c.issueDate ? c.issueDate.toISOString() : null,
        totalMediaCount: c.totalMediaCount,
        verificationToken: c.verificationToken,
      }))}
      wasteNotes={collections.map((col) => ({
        id: col.id,
        reference: col.reference,
        status: col.status,
        date: (col.collectedAt || col.scheduledDate || new Date()).toISOString(),
        siteName: col.site?.name || col.postcode,
        address: `${col.address}, ${col.postcode}`,
        itemCount: col.actualItemCount ?? col._count.assets ?? col.itemEstimate,
        signedBy: col.signatureName,
      }))}
      complianceDocs={orgDocuments.map((d) => ({
        id: d.id,
        reference: d.reference,
        title: d.title,
        description: d.description,
        category: d.category,
        fileName: d.fileName,
        fileUrl: d.fileUrl,
        version: d.version,
        updatedAt: d.updatedAt.toISOString(),
      }))}
    />
  );
}
