import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { pinRateLimited, recordPinAttempt, startSession } from "@/lib/auth";

/** Office sign-in with email and password. */
export async function POST(req: Request) {
  const body = (await req.json()) as { email?: string; password?: string; deviceId?: string };
  const key = `pw:${(body.email ?? "").toLowerCase()}`;
  if (pinRateLimited(key)) return NextResponse.json({ ok: false, message: "Too many tries. Wait a minute." }, { status: 429 });
  const user = body.email ? await db.user.findUnique({ where: { email: body.email.toLowerCase().trim() }, include: { memberships: true } }) : null;
  const ok = !!user && user.active && !!user.passwordHash && (await bcrypt.compare(body.password ?? "", user.passwordHash));
  recordPinAttempt(key, ok);
  if (!ok || !user) return NextResponse.json({ ok: false, message: "Email or password is wrong." }, { status: 401 });
  const fid = user.memberships.find((m) => m.isDefault)?.facilityId ?? user.memberships[0]?.facilityId;
  const any = fid ?? (await db.facility.findFirst({ where: { companyId: user.companyId } }))?.id;
  if (!any) return NextResponse.json({ ok: false, message: "No facility set up for this account." }, { status: 400 });
  await startSession({ uid: user.id, cid: user.companyId, fid: any, mode: "office", did: body.deviceId });
  return NextResponse.json({ ok: true, name: user.name });
}
