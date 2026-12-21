import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { standardStats } from "@/lib/timer";
import { Shell, PageTitle } from "@/components/Shell";
import { Empty } from "@/components/ui";
import { addStandard, removeStandard, saveStandard, targetFromAverage } from "../actions";

/** Pieces or stages, their targets, and the averages to set targets from. */
export default async function TimerSetup() {
  const user = await requireUser("timer.manage");
  const stats = await standardStats(db, user.facilityId, 90);
  return (
    <Shell user={user}>
      <PageTitle
        sub="Averages cover the last 90 days"
        actions={
          <Link href="/timer" className="btn-secondary">
            Back to timer
          </Link>
        }
      >
        Pieces and targets
      </PageTitle>
      <form action={addStandard} className="card mb-4 grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
        <label>
          <span className="label">Piece or stage</span>
          <input name="name" required maxLength={80} className="input" placeholder="Nightstand: drawer boxes" />
        </label>
        <label>
          <span className="label">Target minutes each (optional)</span>
          <input name="targetMinutes" type="number" inputMode="numeric" min={1} max={10000} className="input" />
        </label>
        <button className="btn">Add</button>
      </form>
      <p className="mb-4 text-slate-600">Not sure of a target? Leave it blank, time a few, then use the average.</p>
      {stats.length === 0 && <Empty>Nothing added yet.</Empty>}
      <ul className="space-y-3">
        {stats.map((s) => {
          const avg = s.averageMinutes === null ? null : Math.max(1, Math.round(s.averageMinutes));
          return (
            <li key={s.id} className="card">
              <form key={s.targetMinutes ?? 0} action={saveStandard} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="average" value={avg ?? ""} />
                <div className="min-w-[220px] flex-1">
                  <div className="text-lg font-bold">{s.name}</div>
                  <div className="text-sm text-slate-600">
                    {avg === null ? "Not timed yet" : `Average ${avg} min each · ${s.pieces} ${s.pieces === 1 ? "piece" : "pieces"} timed`}
                    {s.onTarget !== null && ` · on target ${Math.round(s.onTarget * 100)}% of the time`}
                  </div>
                </div>
                <label>
                  <span className="label">Target minutes</span>
                  <input name="targetMinutes" type="number" inputMode="numeric" min={1} max={10000} defaultValue={s.targetMinutes ?? ""} className="input w-28" />
                </label>
                <button className="btn">Save</button>
                {avg !== null && avg !== s.targetMinutes && (
                  <button formAction={targetFromAverage} formNoValidate className="btn-secondary">
                    Use average ({avg})
                  </button>
                )}
                <button formAction={removeStandard} formNoValidate className="min-h-[44px] px-2 text-slate-600 underline" aria-label={`Remove ${s.name}`}>
                  Remove
                </button>
              </form>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}
