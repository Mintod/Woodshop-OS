import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ANDON_CAUSES, ANDON_LABELS } from "@/lib/andon";
import { Shell, PageTitle } from "@/components/Shell";
import { SmallAction } from "@/components/ActionButton";
import { AndonButton } from "@/components/AndonButton";
import { Empty, ago } from "@/components/ui";
import { ResolveButton } from "./ResolveButton";

/** Screen 18: raise andon and the andon list for responders. */
export default async function AndonPage() {
  const user = await requireUser();
  const [open, recent] = await Promise.all([
    db.andonCall.findMany({ where: { facilityId: user.facilityId, status: { not: "RESOLVED" } }, orderBy: { raisedAt: "asc" } }),
    db.andonCall.findMany({ where: { facilityId: user.facilityId, status: "RESOLVED" }, orderBy: { resolvedAt: "desc" }, take: 20 }),
  ]);
  const ids = [...open, ...recent].flatMap((a) => [a.raisedById, a.acknowledgedById, a.resolvedById]).filter(Boolean) as string[];
  const names = new Map((await db.user.findMany({ where: { id: { in: ids } } })).map((u) => [u.id, u.name]));
  const respond = user.perms.has("andon.respond");
  const mins = (a: Date, b: Date | null) => (b ? Math.round((b.getTime() - a.getTime()) / 60000) : null);
  return (
    <Shell user={user}>
      <PageTitle sub="Problems made visible right away">Andon</PageTitle>
      <div className="mb-6">
        <AndonButton />
      </div>
      <h2 className="mb-2 text-xl font-bold">Open ({open.length})</h2>
      {open.length === 0 && <Empty>All clear.</Empty>}
      <div className="mb-8 grid gap-3">
        {open.map((a) => (
          <div key={a.id} id={a.id} className={`card border-2 ${a.status === "RAISED" ? "border-hold" : "border-wip"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-xl font-bold">
                {a.status === "RAISED" ? "🔴" : "🟡"} {ANDON_LABELS[a.category]} {a.locationText ? `· ${a.locationText}` : ""}
              </div>
              <div className="text-slate-600">
                {ago(a.raisedAt)} by {a.raisedById ? names.get(a.raisedById) : "?"}
                {a.escalationLevel > 0 && <b className="ml-2 text-hold">ESCALATED</b>}
              </div>
            </div>
            {a.note && <p>{a.note}</p>}
            <p className="text-slate-700">{a.acknowledgedById ? `${names.get(a.acknowledgedById)} is on the way (${ago(a.acknowledgedAt)})` : "Waiting for someone to respond"}</p>
            {respond && (
              <div className="mt-2 flex flex-wrap gap-2">
                {a.status === "RAISED" && <SmallAction type="andon.ack" payload={{ andonId: a.id }} label="I'm on my way" />}
                <ResolveButton andonId={a.id} causes={ANDON_CAUSES} />
              </div>
            )}
          </div>
        ))}
      </div>
      <h2 className="mb-2 text-xl font-bold">Recently resolved</h2>
      <div className="overflow-x-auto rounded-xl bg-white">
        <table className="table">
          <thead>
            <tr>
              <th>What</th>
              <th>Where</th>
              <th>Raised</th>
              <th>Response</th>
              <th>Resolved</th>
              <th>Cause</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((a) => (
              <tr key={a.id}>
                <td>{ANDON_LABELS[a.category]}</td>
                <td>{a.locationText}</td>
                <td>
                  {ago(a.raisedAt)} · {a.raisedById ? names.get(a.raisedById) : ""}
                </td>
                <td>{mins(a.raisedAt, a.acknowledgedAt) ?? "–"} min</td>
                <td>
                  {mins(a.raisedAt, a.resolvedAt)} min · {a.resolvedById ? names.get(a.resolvedById) : ""}
                </td>
                <td>{a.cause}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
