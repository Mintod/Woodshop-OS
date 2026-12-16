import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { maybeRunEscalations } from "@/lib/tasks";

/** Badge counts for the nav and new-notification toasts. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  const groups = await db.groupMember.findMany({ where: { userId: user.id }, select: { groupId: true } });
  const [tasks, unread, latest] = await Promise.all([
    db.task.count({
      where: {
        facilityId: user.facilityId,
        status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] },
        OR: [{ assigneeUserId: user.id }, { assigneeGroupId: { in: groups.map((g) => g.groupId) } }, { claimedById: user.id }],
      },
    }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    db.notification.findFirst({ where: { userId: user.id, readAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  await maybeRunEscalations();
  return NextResponse.json({ ok: true, tasks, unread, latest: latest ? { id: latest.id, title: latest.title, url: latest.url, urgent: latest.urgent, at: latest.createdAt } : null });
}
