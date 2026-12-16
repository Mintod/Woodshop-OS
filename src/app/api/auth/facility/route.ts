import { NextResponse } from "next/server";
import { requireApiUser, startSession } from "@/lib/auth";
import { jsonError } from "@/lib/api";

/** ORG-2: switch facility with one tap. */
export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const { facilityId } = (await req.json()) as { facilityId: string };
    if (!user.facilities.some((f) => f.id === facilityId)) return NextResponse.json({ ok: false, message: "Not a member of that facility" }, { status: 403 });
    await startSession({ uid: user.id, cid: user.companyId, fid: facilityId, mode: user.mode, did: user.deviceId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
