import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { ActionButton } from "@/components/ActionButton";
import { Empty, Pill, ago } from "@/components/ui";
import { MarkAllRead } from "./MarkAllRead";
import { PushSetup } from "../settings/PushSetup";
import { pushEnabled } from "@/lib/push";

const PRIORITY: Record<string, string> = { URGENT: "bg-hold text-white", HIGH: "bg-amber-200 text-amber-900", NORMAL: "bg-slate-100 text-slate-700", LOW: "bg-slate-50 text-slate-500" };

/** Screen 4: My tasks. Assigned and claimable tasks with one-tap actions (TSK-4). */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await requireUser();
  const { view } = await searchParams;
  const groups = await db.groupMember.findMany({ where: { userId: user.id }, include: { group: true } });
  const groupIds = groups.map((g) => g.groupId);
  const all = view === "all" && user.perms.has("dashboard.view");
  const tasks = await db.task.findMany({
    where: {
      facilityId: user.facilityId,
      status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] },
      ...(all ? {} : { OR: [{ assigneeUserId: user.id }, { assigneeGroupId: { in: groupIds } }, { claimedById: user.id }] }),
    },
    include: { assigneeGroup: true },
    orderBy: [{ createdAt: "asc" }],
    take: 200,
  });
  const order = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 } as Record<string, number>;
  tasks.sort((a, b) => order[a.priority] - order[b.priority] || a.createdAt.getTime() - b.createdAt.getTime());
  const claimers = new Map((await db.user.findMany({ where: { id: { in: tasks.map((t) => t.claimedById).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  const notes = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 });

  return (
    <Shell user={user}>
      <PageTitle
        sub={groups.length ? `You get tasks for: ${groups.map((g) => g.group.name).join(", ")}` : "Tasks assigned to you"}
        actions={
          user.perms.has("dashboard.view") && (
            <Link className="btn-secondary" href={all ? "/tasks" : "/tasks?view=all"}>
              {all ? "Only mine" : "All open tasks"}
            </Link>
          )
        }
      >
        {all ? "All open tasks" : "My tasks"}
      </PageTitle>
      {tasks.length === 0 && <Empty>Nothing waiting on you. 👍</Empty>}
      <div className="grid gap-3">
        {tasks.map((t) => {
          const mine = t.claimedById === user.id;
          const claimedByOther = t.claimedById && !mine;
          return (
            <div key={t.id} className={`card ${t.priority === "URGENT" ? "border-2 border-hold" : ""}`}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Pill cls={PRIORITY[t.priority]}>{t.priority}</Pill>
                {t.escalationLevel > 0 && <Pill cls="bg-red-100 text-hold">Escalated</Pill>}
                <span className="text-sm text-slate-500">
                  {ago(t.createdAt)}
                  {t.assigneeGroup ? ` · ${t.assigneeGroup.name}` : ""}
                  {t.claimedById ? ` · ${claimers.get(t.claimedById) ?? "someone"} has it` : ""}
                </span>
              </div>
              <Link href={`/tasks/${t.id}`} className="block text-xl font-bold hover:underline">
                {t.title}
              </Link>
              {t.detail && <p className="text-slate-700">{t.detail}</p>}
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {!t.claimedById && <ActionButton type="task.claim" payload={{ taskId: t.id }} label="I've got it" tone="primary" />}
                {!claimedByOther && <ActionButton type="task.done" payload={{ taskId: t.id }} label={doneLabel(t.sourceTable)} tone="success" />}
                <Link href={sourceUrl(t)} className="floor-btn border-2 border-slate-300 bg-white">
                  Open
                </Link>
              </div>
            </div>
          );
        })}
      </div>
      {user.mode === "office" && (
        <div className="card mt-8">
          <h2 className="mb-2 font-bold">Get alerts on this phone</h2>
          <PushSetup enabled={pushEnabled()} publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} floor={false} />
        </div>
      )}
      <div className="mt-8">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xl font-bold">Recent notifications</h2>
          <MarkAllRead />
        </div>
        {notes.length === 0 ? (
          <Empty>No notifications yet.</Empty>
        ) : (
          <ul className="divide-y rounded-xl bg-white">
            {notes.map((n) => (
              <li key={n.id} className={`p-3 ${n.readAt ? "text-slate-500" : "font-semibold"}`}>
                <Link href={n.url ?? "/tasks"} className="hover:underline">
                  {n.urgent ? "🔴 " : ""}
                  {n.title}
                </Link>
                <span className="ml-2 text-sm font-normal text-slate-400">{ago(n.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}

function doneLabel(source: string) {
  if (source === "ReplenishmentRequest") return "Restocked";
  if (source === "AndonCall") return "Resolved";
  if (source === "MaintenanceTicket") return "Fixed";
  return "Done";
}

function sourceUrl(t: { sourceTable: string; sourceId: string; id: string }) {
  switch (t.sourceTable) {
    case "MaintenanceTicket":
      return `/maintenance/${t.sourceId}`;
    case "AndonCall":
      return `/andon#${t.sourceId}`;
    case "ReplenishmentRequest":
      return `/kanban?request=${t.sourceId}`;
    case "Sop":
      return `/sops/${t.sourceId}`;
    case "Kaizen":
      return `/kaizen#${t.sourceId}`;
    default:
      return `/tasks/${t.id}`;
  }
}
