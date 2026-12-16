import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { boardData } from "@/lib/board";
import { maybeRunEscalations } from "@/lib/tasks";

/** Board JSON for dashboards (session) and kiosk displays (display token, VIS-1). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  let facilityId: string | null = null;
  let departmentId: string | null = url.searchParams.get("department");
  if (token) {
    const t = await db.displayToken.findUnique({ where: { token } });
    if (!t || t.revokedAt) return NextResponse.json({ ok: false, message: "Display token not valid" }, { status: 401 });
    facilityId = t.facilityId;
    departmentId = t.departmentId;
  } else {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, message: "Not signed in" }, { status: 401 });
    facilityId = user.facilityId;
  }
  await maybeRunEscalations();
  return NextResponse.json(await boardData(facilityId, departmentId));
}
