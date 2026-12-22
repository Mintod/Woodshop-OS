import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { qrFor } from "@/lib/qr";
import { Shell, PageTitle } from "@/components/Shell";
import { LinkButton, MachineStatusPill, ago, Empty } from "@/components/ui";
import { AndonButton } from "@/components/AndonButton";
import { MachineForm } from "../MachineForm";
import { setQualification, linkSop } from "../actions";

/** Screen 12: machine page with status, SOPs, tickets and qualified people. */
export default async function MachineDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { saved } = await searchParams;
  const m = await db.machine.findUnique({
    where: { id },
    include: { department: true, sops: { include: { sop: true } }, qualifications: true },
  });
  if (!m || m.facilityId !== user.facilityId) notFound();
  const [tickets, people, allSops] = await Promise.all([
    db.maintenanceTicket.findMany({ where: { machineId: id }, orderBy: { createdAt: "desc" }, take: 25 }),
    db.user.findMany({ where: { companyId: user.companyId, active: true, memberships: { some: { facilityId: user.facilityId } } }, orderBy: { name: "asc" } }),
    db.sop.findMany({ where: { companyId: user.companyId, archivedAt: null }, orderBy: { title: "asc" } }),
  ]);
  const names = new Map(people.map((p) => [p.id, p.name]));
  const qr = (await qrFor(db, "Machine", [id])).get(id);
  const downHours = tickets.reduce((s, t) => s + (t.downtimeStart ? ((t.downtimeEnd ?? new Date()).getTime() - t.downtimeStart.getTime()) / 3600000 : 0), 0);
  const canEdit = user.perms.has("machines.edit");
  return (
    <Shell user={user} crumb={m.name} andonContext={{ machineId: m.id }}>
      <PageTitle
        sub={[m.make, m.model, m.department?.name, qr].filter(Boolean).join(" · ")}
        actions={
          <>
            <MachineStatusPill status={m.status} />
            {qr && user.perms.has("labels.print") && (
              <Link className="btn-secondary" target="_blank" href={`/labels/print?format=5163&type=MCH&ids=${m.id}`}>
                Print label
              </Link>
            )}
          </>
        }
      >
        {m.name}
      </PageTitle>
      {saved && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Saved.</p>}
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <LinkButton href={`/machines/${m.id}/report`} tone="warn">
          Report issue
        </LinkButton>
        <AndonButton context={{ machineId: m.id }} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 text-xl font-bold">SOPs and setups</h2>
          {m.sops.length === 0 && <Empty>No SOPs linked.</Empty>}
          <ul className="space-y-2">
            {m.sops.map(({ sop }) => (
              <li key={sop.id} className="card flex items-center justify-between">
                <Link href={`/sops/${sop.id}`} className="font-semibold text-raw hover:underline">
                  📘 {sop.title}
                </Link>
                {user.perms.has("sop.edit") && (
                  <form action={linkSop}>
                    <input type="hidden" name="machineId" value={m.id} />
                    <input type="hidden" name="sopId" value={sop.id} />
                    <input type="hidden" name="unlink" value="1" />
                    <button className="text-xs text-slate-400 hover:text-hold">unlink</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {user.perms.has("sop.edit") && (
            <form action={linkSop} className="mt-2 flex gap-2">
              <input type="hidden" name="machineId" value={m.id} />
              <select name="sopId" className="input" required>
                <option value="">Link an SOP…</option>
                {allSops.filter((s) => !m.sops.some((x) => x.sopId === s.id)).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <button className="btn-secondary">Link</button>
            </form>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-xl font-bold">Maintenance history</h2>
          <p className="mb-2 text-sm text-slate-600">
            {tickets.length} tickets · {downHours.toFixed(1)} h down (last {tickets.length})
          </p>
          {tickets.length === 0 && <Empty>No tickets yet.</Empty>}
          <ul className="divide-y rounded-xl bg-white">
            {tickets.map((t) => (
              <li key={t.id} className="p-3">
                <Link href={`/maintenance/${t.id}`} className="font-semibold hover:underline">
                  #{t.number} {t.issue}
                </Link>
                <div className="text-sm text-slate-500">
                  {t.status.replace("_", " ").toLowerCase()} · {t.priority.toLowerCase()} · {ago(t.createdAt)}
                  {t.repeatFlag && <span className="ml-1 font-bold text-hold">REPEAT</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-bold">Who can run it</h2>
          <p className="mb-2 text-sm text-slate-600">
            {m.qualificationRequired ? "Qualification required: unqualified operators see a warning on the scan page." : "Qualification not required."}{" "}
            {m.qualifications.filter((q) => q.level !== "IN_TRAINING").length < 2 && <b className="text-hold">Fewer than 2 qualified people (single point of failure).</b>}
          </p>
          <ul className="mb-2 space-y-1">
            {m.qualifications.map((q) => (
              <li key={q.id}>
                {names.get(q.userId)}: <b>{q.level.toLowerCase().replace("_", " ")}</b>
              </li>
            ))}
          </ul>
          {canEdit && (
            <form action={setQualification} className="flex flex-wrap gap-2">
              <input type="hidden" name="machineId" value={m.id} />
              <select name="userId" className="input w-48" required>
                <option value="">Person…</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select name="level" className="input w-40">
                <option value="QUALIFIED">Qualified</option>
                <option value="IN_TRAINING">In training</option>
                <option value="TRAINER">Trainer</option>
                <option value="NONE">Remove</option>
              </select>
              <button className="btn-secondary">Set</button>
            </form>
          )}
        </section>
      </div>

      {canEdit && (
        <div className="mt-8">
          <h2 className="mb-2 text-xl font-bold">Machine record</h2>
          <MachineForm user={user} machine={m} />
        </div>
      )}
    </Shell>
  );
}
