import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { renderCertificatePdfBuffer } from "@/lib/certificate-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const userId = session.user.id;

    // Fetch certificate with organization, customer, and items
    const certificate = await prisma.certificate.findUnique({
      where: { id },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            tradingName: true,
            registrationNumber: true,
            vatNumber: true,
            registeredAddress: true,
            contactEmail: true,
            contactPhone: true,
            website: true,
            primaryColor: true,
            documentHeader: true,
            documentFooter: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            reference: true,
            address: true,
            postcode: true,
          },
        },
        items: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            mediaReference: true,
            mediaType: true,
            serialNumber: true,
            assetTag: true,
            processingType: true,
            processingMethod: true,
            processingDate: true,
            outcomeStatus: true,
            verifiedByName: true,
          },
        },
      },
    });

    if (!certificate) {
      return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
    }

    // Authorize either as active staff member of the org OR authorized customer portal user
    const [membership, customerAccess] = await Promise.all([
      prisma.membership.findFirst({
        where: {
          userId,
          organizationId: certificate.organizationId,
          isActive: true,
        },
        select: { id: true, role: true },
      }),
      prisma.customerAccess.findFirst({
        where: {
          userId,
          customerId: certificate.customerId,
          customer: {
            organizationId: certificate.organizationId,
            status: "ACTIVE",
          },
        },
        select: { id: true },
      }),
    ]);

    if (!membership && !customerAccess) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Customers may only download issued, revoked, or superseded certificates (never drafts)
    if (!membership && (certificate.status === "DRAFT" || certificate.status === "PENDING_APPROVAL")) {
      return NextResponse.json(
        { error: "Certificate is not yet issued" },
        { status: 403 }
      );
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.AUTH_URL ||
      request.nextUrl.origin;

    const { buffer, checksum } = await renderCertificatePdfBuffer(
      certificate,
      origin
    );

    // Record generation timestamp & checksum asynchronously (non-blocking)
    prisma.certificate
      .update({
        where: { id: certificate.id },
        data: {
          pdfGeneratedAt: new Date(),
          documentChecksum: checksum,
          templateVersion: "1.0",
        },
      })
      .catch((err) => {
        console.error("Failed to update certificate PDF metadata:", err);
      });

    const safeNumber = certificate.certificateNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
    const disposition =
      request.nextUrl.searchParams.get("inline") === "1"
        ? "inline"
        : "attachment";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${safeNumber}.pdf"`,
        "Content-Length": String(buffer.length),
        "X-Document-Checksum": checksum,
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error) {
    console.error("Certificate PDF generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate certificate PDF" },
      { status: 500 }
    );
  }
}
