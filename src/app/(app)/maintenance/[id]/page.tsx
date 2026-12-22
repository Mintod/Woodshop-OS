import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { SmallAction } from "@/components/ActionButton";
import { MachineStatusPill, Photo, Pill, ago } from "@/components/ui";
import { CompleteForm } from "./CompleteForm";

const FLOW = ["REPORTED", "ASSIGNED", "IN_PROGRESS", "WAITING_PARTS", "COMPLETED", "VERIFIED"];

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("maintenance.report");
  const { id } = await params;
  const t = await db.maintenanceTicket.findUnique({ where: { id }, include: { machine: true } });
  if (!t || t.facilityId !== user.facilityId) notFound();
  const names = new Map((await db.user.findMany({ where: { id: { in: [t.reportedById, t.assignedToId].filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  const history = await db.auditLog.findMany({ where: { tableName: "MaintenanceTicket", recordId: id }, orderBy: { at: "asc" } });
  const hNames = new Map((await db.user.findMany({ where: { id: { in: history.map((h) => h.userId).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  const work = user.perms.has("maintenance.work");
  const open = ["REPORTED", "ASSIGNED", "IN_PROGRESS", "WAITING_PARTS"].includes(t.status);
  const isReporter = t.reportedById === user.id;
  return (
    <Shell user={user} crumb={`#${t.number} ${t.issue}`} andonContext={{ machineId: t.machineId }}>
      <PageTitle
        sub={
          <>
            <Link href={`/machines/${t.machineId}`} className="text-raw underline">
              {t.machine.name}
            </Link>{" "}
            <MachineStatusPill status={t.machine.status} /> · reported by {t.reportedById ? names.get(t.reportedById) : "?"} {ago(t.createdAt)}
          </>
        }
      >
        #{t.number}: {t.issue}
      </PageTitle>
      <div className="mb-4 flex flex-wrap gap-2">
        <Pill cls="bg-slate-800 text-white">{t.status.replace("_", " ")}</Pill>
        <Pill cls={t.priority === "URGENT" ? "bg-hold text-white" : "bg-slate-100"}>{t.priority}</Pill>
        <Pill cls="bg-slate-100">Can run: {t.canRun === "CARE" ? "with care" : t.canRun.toLowerCase()}</Pill>
        {t.repeatFlag && <Pill cls="bg-red-100 text-hold">Repeat problem: root-cause review</Pill>}
        <Pill cls="bg-slate-100">Assigned: {t.assignedToId ? names.get(t.assignedToId) : "maintenance group"}</Pill>
      </div>
      <ol className="mb-4 flex flex-wrap gap-1 text-sm">
        {FLOW.map((s) => (
          <li key={s} className={`rounded px-2 py-1 ${FLOW.indexOf(s) <= FLOW.indexOf(t.status) ? "bg-raw text-white" : "bg-slate-200 text-slate-600"}`}>
            {s.replace("_", " ").toLowerCase()}
          </li>
        ))}
      </ol>
      <Photo id={t.photoId} className="mb-4 max-h-72 rounded-xl" />
      {t.downtimeStart && (
        <p className="mb-4">
          Down since {t.downtimeStart.toLocaleString()} {t.downtimeEnd ? `until ${t.downtimeEnd.toLocaleString()}` : "(still down)"}
        </p>
      )}
      {work && open && (
        <div className="mb-4 flex flex-wrap gap-2">
          {t.assignedToId !== user.id && <SmallAction type="ticket.status" payload={{ ticketId: t.id, status: "ASSIGNED", assignedToId: user.id }} label="Assign to me" />}
          {t.status !== "IN_PROGRESS" && <SmallAction type="ticket.status" payload={{ ticketId: t.id, status: "IN_PROGRESS" }} label="Start work" />}
          {t.status !== "WAITING_PARTS" && <SmallAction type="ticket.status" payload={{ ticketId: t.id, status: "WAITING_PARTS" }} label="Waiting for parts" tone="neutral" />}
          <SmallAction type="ticket.status" payload={{ ticketId: t.id, status: "CANCELLED" }} label="Cancel" tone="neutral" confirm="Cancel this ticket?" />
        </div>
      )}
      {work && open && <CompleteForm ticketId={t.id} />}
      {t.status === "COMPLETED" && (isReporter || user.perms.has("andon.respond")) && (
        <div className="mb-4">
          <SmallAction type="ticket.status" payload={{ ticketId: t.id, status: "VERIFIED" }} label="Verify it's fixed" tone="success" />
        </div>
      )}
      {(t.fixNotes || t.causeCode) && (
        <div className="card mt-4">
          <b>Fix:</b> {t.fixNotes} {t.causeCode && <span className="text-slate-500">(cause: {t.causeCode})</span>} {t.laborMinutes ? `· ${t.laborMinutes} min` : ""}
        </div>
      )}
      <h2 className="mb-2 mt-6 font-bold">History</h2>
      <ul className="text-sm text-slate-700">
        {history.map((h) => (
          <li key={h.id}>
            {h.at.toLocaleString()} · {h.action} {h.after && typeof h.after === "object" && "status" in h.after ? `→ ${String((h.after as { status: string }).status).toLowerCase()}` : ""} by {h.userId ? hNames.get(h.userId) : "system"}
          </li>
        ))}
      </ul>
    </Shell>
  );
}
