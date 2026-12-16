import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { Empty, Pill, ago } from "@/components/ui";

const PRI: Record<string, string> = { URGENT: "bg-hold text-white", HIGH: "bg-amber-200 text-amber-900", NORMAL: "bg-slate-100", LOW: "bg-slate-50 text-slate-500" };

/** Screen 14: maintenance tickets (basic workflow; PM schedules arrive in Phase 3). */
export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requireUser("maintenance.report");
  const { show } = await searchParams;
  const closed = show === "closed";
  const tickets = await db.maintenanceTicket.findMany({
    where: { facilityId: user.facilityId, status: closed ? { in: ["COMPLETED", "VERIFIED", "CANCELLED"] } : { in: ["REPORTED", "ASSIGNED", "IN_PROGRESS", "WAITING_PARTS"] } },
    include: { machine: true },
    orderBy: closed ? { updatedAt: "desc" } : { createdAt: "asc" },
    take: 200,
  });
  const order = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 } as Record<string, number>;
  if (!closed) tickets.sort((a, b) => order[a.priority] - order[b.priority] || a.createdAt.getTime() - b.createdAt.getTime());
  const names = new Map((await db.user.findMany({ where: { id: { in: tickets.flatMap((t) => [t.assignedToId, t.reportedById]).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  return (
    <Shell user={user}>
      <PageTitle
        actions={
          <Link className="btn-secondary" href={closed ? "/maintenance" : "/maintenance?show=closed"}>
            {closed ? "Show open" : "Show closed"}
          </Link>
        }
      >
        Maintenance {closed ? "(closed)" : ""}
      </PageTitle>
      {tickets.length === 0 && <Empty>{closed ? "No closed tickets." : "No open tickets. 🎉"}</Empty>}
      <div className="overflow-x-auto rounded-xl bg-white">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Machine</th>
              <th>Issue</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Assigned</th>
              <th>Reported</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t.id}>
                <td>
                  <Link className="font-semibold text-raw" href={`/maintenance/${t.id}`}>
                    {t.number}
                  </Link>
                </td>
                <td>{t.machine.name}</td>
                <td>
                  <Link className="hover:underline" href={`/maintenance/${t.id}`}>
                    {t.issue}
                  </Link>
                  {t.repeatFlag && <Pill cls="ml-1 bg-red-100 text-hold">REPEAT</Pill>}
                  {t.canRun === "NO" && <Pill cls="ml-1 bg-hold text-white">DOWN</Pill>}
                </td>
                <td>
                  <Pill cls={PRI[t.priority]}>{t.priority}</Pill>
                </td>
                <td>{t.status.replace("_", " ").toLowerCase()}</td>
                <td>{t.assignedToId ? names.get(t.assignedToId) : "Maintenance"}</td>
                <td>
                  {ago(t.createdAt)}
                  <div className="text-xs text-slate-500">{t.reportedById ? names.get(t.reportedById) : ""}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
