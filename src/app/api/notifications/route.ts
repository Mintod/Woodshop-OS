import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const { ids, all } = (await req.json()) as { ids?: string[]; all?: boolean };
    await db.notification.updateMany({
      where: { userId: user.id, readAt: null, ...(all ? {} : { id: { in: ids ?? [] } }) },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
