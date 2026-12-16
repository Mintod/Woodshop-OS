import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pinLookup, pinRateLimited, recordPinAttempt, startSession } from "@/lib/auth";
import { normalizeCode } from "@/lib/qr";

/** Shared-tablet sign-in with a 4-6 digit PIN or an employee badge QR (screen 1). */
export async function POST(req: Request) {
  const body = (await req.json()) as { facilityId?: string; pin?: string; badge?: string; deviceId?: string };
  const limiterKey = body.deviceId || req.headers.get("x-forwarded-for") || "anon";
  if (pinRateLimited(limiterKey)) return NextResponse.json({ ok: false, message: "Too many tries. Wait a minute." }, { status: 429 });
  const facility = body.facilityId ? await db.facility.findUnique({ where: { id: body.facilityId } }) : null;
  if (!facility) return NextResponse.json({ ok: false, message: "Pick this tablet's facility first." }, { status: 400 });
  let user = null;
  if (body.badge) {
    const code = normalizeCode(body.badge);
    const qr = await db.qrCode.findUnique({ where: { shortId: code } });
    if (qr && qr.type === "EMP" && qr.status === "active") user = await db.user.findUnique({ where: { id: qr.recordId } });
    if (!user) user = await db.user.findUnique({ where: { badgeCode: code } });
  } else if (body.pin && /^\d{4,6}$/.test(body.pin)) {
    user = await db.user.findUnique({ where: { companyId_pinLookup: { companyId: facility.companyId, pinLookup: pinLookup(body.pin) } } });
  }
  const member =
    user &&
    user.active &&
    user.companyId === facility.companyId &&
    (await db.facilityMembership.findUnique({ where: { userId_facilityId: { userId: user.id, facilityId: facility.id } } }));
  recordPinAttempt(limiterKey, !!member);
  if (!user || !member) return NextResponse.json({ ok: false, message: body.badge ? "Badge not recognized." : "PIN not recognized." }, { status: 401 });
  await startSession({ uid: user.id, cid: user.companyId, fid: facility.id, mode: "floor", did: body.deviceId });
  return NextResponse.json({ ok: true, name: user.name });
}
