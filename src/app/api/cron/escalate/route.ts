import { NextResponse } from "next/server";
import { runEscalations } from "@/lib/tasks";
import { deliverPendingPush } from "@/lib/push";

/** Call every minute from a scheduler (Vercel Cron, GitHub Actions, cron-job.org). */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  const escalated = await runEscalations();
  const pushed = await deliverPendingPush();
  return NextResponse.json({ ok: true, escalated, pushed });
}
