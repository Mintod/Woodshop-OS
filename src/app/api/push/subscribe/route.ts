import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";

/** Register this phone/tablet for web push. Shared floor tablets are skipped (NTF-3). */
export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    if (user.mode === "floor") return NextResponse.json({ ok: false, message: "Shared tablets don't get personal push. Sign in with email on your own phone." }, { status: 400 });
    const sub = (await req.json()) as { endpoint: string; keys: { p256dh: string; auth: string } };
    await db.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: { userId: user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      update: { userId: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
