import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ACTIVE_ORG_COOKIE } from "@/lib/access";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const preferredOrgId = request.cookies.get(ACTIVE_ORG_COOKIE)?.value;

  // Respect the active organisation cookie while enforcing active membership
  let membership = preferredOrgId
    ? await prisma.membership.findFirst({
        where: {
          userId: session.user.id,
          organizationId: preferredOrgId,
          isActive: true,
        },
        select: { organizationId: true },
      })
    : null;

  if (!membership) {
    membership = await prisma.membership.findFirst({
      where: { userId: session.user.id, isActive: true },
      select: { organizationId: true },
      orderBy: { id: "asc" },
    });
  }

  if (!membership) {
    return NextResponse.json({ error: "No organization access" }, { status: 403 });
  }

  const searchParams = request.nextUrl.searchParams;
  const query = (searchParams.get("q") || "").trim();
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));

  if (!query) {
    return NextResponse.json({ assets: [] });
  }

  try {
    const assets = await prisma.asset.findMany({
      where: {
        organizationId: membership.organizationId,
        OR: [
          { assetTag: { contains: query, mode: "insensitive" } },
          { serialNumber: { contains: query, mode: "insensitive" } },
          { manufacturer: { contains: query, mode: "insensitive" } },
          { model: { contains: query, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        assetTag: true,
        category: true,
        manufacturer: true,
        model: true,
        serialNumber: true,
        status: true,
      },
      take: limit,
      orderBy: { assetTag: "asc" },
    });

    return NextResponse.json({ assets });
  } catch (error) {
    console.error("Asset search error:", error);
    return NextResponse.json(
      { error: "Failed to search assets" },
      { status: 500 }
    );
  }
}
