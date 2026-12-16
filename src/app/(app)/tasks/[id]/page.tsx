import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { ActionButton } from "@/components/ActionButton";
import { ago } from "@/components/ui";

export default async function TaskDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const t = await db.task.findUnique({ where: { id }, include: { events: { orderBy: { createdAt: "asc" } }, assigneeGroup: true } });
  if (!t || t.facilityId !== user.facilityId) notFound();
  const names = new Map((await db.user.findMany({ where: { id: { in: t.events.map((e) => e.userId).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  const open = ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"].includes(t.status);
  return (
    <Shell user={user}>
      <PageTitle sub={`${t.status.toLowerCase().replace("_", " ")} · ${t.priority.toLowerCase()} · ${t.assigneeGroup?.name ?? ""}`}>{t.title}</PageTitle>
      {t.detail && <p className="mb-4 text-lg">{t.detail}</p>}
      {open && (
        <div className="mb-6 grid gap-2 sm:grid-cols-2">
          {!t.claimedById && <ActionButton type="task.claim" payload={{ taskId: t.id }} label="I've got it" />}
          <ActionButton type="task.done" payload={{ taskId: t.id }} label="Done" tone="success" />
        </div>
      )}
      <h2 className="mb-2 text-lg font-bold">History</h2>
      <ul className="space-y-1">
        {t.events.map((e) => (
          <li key={e.id}>
            {e.action.replace(":", " to ")} {e.userId ? `by ${names.get(e.userId) ?? "?"}` : ""} <span className="text-slate-500">{ago(e.createdAt)}</span>
          </li>
        ))}
      </ul>
      <Link href="/tasks" className="mt-6 inline-block text-raw underline">
        Back to tasks
      </Link>
    </Shell>
  );
}
