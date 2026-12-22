import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtMinutes, problemLine, problemsFor } from "@/lib/quality";
import { Shell, PageTitle } from "@/components/Shell";
import { ExportLink } from "@/components/ExportLink";
import { SmallAction } from "@/components/ActionButton";
import { Empty, Photo, Pill, ago } from "@/components/ui";
import { reopenProblem, solveProblem } from "./actions";

const RANGES = [7, 30, 90];

/** Quality tool: the top 3 problems right now, everything else ranked below, the log and what was solved. */
export default async function QualityPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const user = await requireUser("quality.log");
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const manage = user.perms.has("quality.manage");
  const [{ problems, entries, hourlyCost }, fixes, depts] = await Promise.all([
    problemsFor(db, user.facilityId, days),
    db.qualityFix.findMany({ where: { facilityId: user.facilityId }, include: { type: true }, orderBy: { solvedAt: "desc" }, take: 10 }),
    db.department.findMany({ where: { facilityId: user.facilityId } }),
  ]);
  const dept = new Map(depts.map((d) => [d.id, d.name]));
  const log = entries.slice(0, 50);
  const names = manage ? new Map((await db.user.findMany({ where: { id: { in: log.map((e) => e.loggedById).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name])) : null;
  const size = (p: (typeof problems)[number]) => p.cost ?? p.minutes;
  const max = Math.max(1, ...problems.map(size));
  return (
    <Shell user={user}>
      <PageTitle
        sub="Fix the biggest problem, then the next one moves up"
        actions={
          <>
            <ExportLink user={user} kind="quality" days={days} />
            {manage && (
              <Link href="/quality/setup" className="btn-secondary">
                Setup
              </Link>
            )}
            <Link href="/quality/new" className="btn">
              Log a problem
            </Link>
          </>
        }
      >
        Quality
      </PageTitle>
      <nav aria-label="Date range" className="mb-4 flex gap-2">
        {RANGES.map((r) => (
          <Link key={r} href={`/quality?days=${r}`} aria-current={r === days ? "page" : undefined} className={r === days ? "btn" : "btn-secondary"}>
            {r} days
          </Link>
        ))}
      </nav>

      <h2 className="mb-2 text-xl font-bold">Top 3 problems</h2>
      {problems.length === 0 && <Empty>Nothing open in the last {days} days. Log a defect or lost time as it happens and the biggest problems show here.</Empty>}
      <div className="mb-6 grid gap-3 lg:grid-cols-3">
        {problems.slice(0, 3).map((p, i) => (
          <div key={p.typeId} className="card flex flex-col">
            <div className="flex items-start gap-3">
              <span className="text-4xl font-black text-slate-400">{i + 1}</span>
              <div>
                <div className="text-xl font-bold">{p.name}</div>
                <div className="text-slate-600">{problemLine(p)}</div>
                <div className="mt-1 flex gap-1">
                  <Pill cls="bg-slate-100">{p.kind === "DEFECT" ? "Defect" : "Lost time"}</Pill>
                  {p.cameBack && <Pill cls="bg-amber-100 text-amber-900">⚠ Came back after a fix</Pill>}
                </div>
              </div>
            </div>
            {manage && (
              <details className="mt-3">
                <summary className="cursor-pointer py-2 font-semibold text-raw">Mark solved</summary>
                <form action={solveProblem} className="space-y-2">
                  <input type="hidden" name="typeId" value={p.typeId} />
                  <label className="label" htmlFor={`fix-${p.typeId}`}>
                    What did you change?
                  </label>
                  <textarea id={`fix-${p.typeId}`} name="note" required maxLength={500} rows={2} className="input py-2" />
                  <button className="btn w-full">Solved</button>
                </form>
              </details>
            )}
          </div>
        ))}
      </div>

      {problems.length > 0 && (
        <section className="card mb-6">
          <h2 className="text-lg font-bold">All open problems</h2>
          <p className="mb-3 text-sm text-slate-600">{hourlyCost !== null ? `Ranked by cost: time lost at $${hourlyCost} an hour, plus material` : "Ranked by time lost"}</p>
          <ul className="space-y-3">
            {problems.map((p) => (
              <li key={p.typeId}>
                <div className="flex flex-wrap justify-between gap-x-4">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-slate-600">{problemLine(p)}</span>
                </div>
                <div className="mt-1 h-3 rounded-r" style={{ width: `${Math.max(0.5, (size(p) / max) * 100)}%`, background: "#257de0" }} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <h2 className="mb-2 text-xl font-bold">Log</h2>
      {log.length === 0 && <Empty>Nothing logged in the last {days} days.</Empty>}
      <ul className="mb-6 divide-y rounded-xl bg-white">
        {log.map((e) => (
          <li key={e.id} className="flex gap-3 p-3">
            <Photo id={e.photoId} className="h-20 w-20 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <div className="font-bold">
                {e.type.name}
                {e.type.kind === "DEFECT" && e.pieces > 1 ? ` × ${e.pieces}` : ""}
              </div>
              <div className="text-sm text-slate-600">
                {[
                  e.minutesLost ? `${fmtMinutes(e.minutesLost)} lost` : null,
                  e.materialCost !== null ? `$${Number(e.materialCost)} material` : null,
                  e.foundInId ? `${e.type.kind === "DEFECT" ? "found in" : "in"} ${dept.get(e.foundInId) ?? "?"}` : null,
                  e.originId ? `started in ${dept.get(e.originId) ?? "?"}` : null,
                  e.jobRef ? `job ${e.jobRef}` : null,
                  ago(e.createdAt),
                  names && e.loggedById ? `logged by ${names.get(e.loggedById) ?? "?"}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
              {e.note && <p>{e.note}</p>}
            </div>
            {manage && <SmallAction type="quality.void" payload={{ entryId: e.id }} label="Remove" tone="neutral" confirm="Remove this entry? It stops counting." />}
          </li>
        ))}
      </ul>

      {fixes.length > 0 && (
        <>
          <h2 className="mb-2 text-xl font-bold">Solved</h2>
          <ul className="divide-y rounded-xl bg-white">
            {fixes.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <b>✓ {x.type.name}</b> <span className="text-sm text-slate-600">{ago(x.solvedAt)}</span>
                  <p>{x.note}</p>
                </div>
                {manage && (
                  <form action={reopenProblem}>
                    <input type="hidden" name="fixId" value={x.id} />
                    <button className="btn-secondary">Not solved</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Shell>
  );
}
