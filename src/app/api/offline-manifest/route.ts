import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

/**
 * QR-11: URLs of scan pages to cache on this device (bins, machines, work centers,
 * locations, published SOPs) so scans still open when Wi-Fi drops.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json([], { status: 401 });
  const fid = user.facilityId;
  const [bins, machines, wcs, locs, sops] = await Promise.all([
    db.kanbanBin.findMany({ where: { card: { facilityId: fid, archivedAt: null } }, select: { id: true } }),
    db.machine.findMany({ where: { facilityId: fid, archivedAt: null }, select: { id: true } }),
    db.workCenter.findMany({ where: { facilityId: fid, archivedAt: null }, select: { id: true } }),
    db.location.findMany({ where: { facilityId: fid, archivedAt: null }, select: { id: true } }),
    db.sop.findMany({ where: { companyId: user.companyId, archivedAt: null, OR: [{ facilityId: fid }, { facilityId: null }] }, select: { id: true } }),
  ]);
  const ids = [...bins, ...machines, ...wcs, ...locs].map((r) => r.id);
  const codes = await db.qrCode.findMany({ where: { recordId: { in: ids }, status: "active" }, select: { shortId: true } });
  return NextResponse.json([...codes.map((c) => `/s/${c.shortId}`), ...sops.map((s) => `/sops/${s.id}`), "/", "/scan", "/andon", "/kaizen"]);
}
