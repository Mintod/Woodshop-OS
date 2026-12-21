import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { qualityTypes } from "@/lib/quality";
import { runningTimers, standardStats } from "@/lib/timer";
import { Shell, PageTitle } from "@/components/Shell";
import { SmallAction } from "@/components/ActionButton";
import { TimerTile } from "@/components/TimerTile";
import { Empty } from "@/components/ui";
import { NoStandards, RunningTimer, StartTimer } from "./MyTimer";

/** Productivity timer: my own job, then (for leads) what the shop is timing and the averages. */
export default async function TimerPage() {
  const user = await requireUser("timer.use");
  const manage = user.perms.has("timer.manage");
  const lead = manage || user.perms.has("dashboard.view");
  const [timers, stats, types] = await Promise.all([
    runningTimers(db, user.facilityId),
    standardStats(db, user.facilityId, 90),
    qualityTypes(db, user.companyId, user.facilityId),
  ]);
  const serverNow = new Date().toISOString();
  const mine = timers.find((t) => t.userId === user.id);
  const others = timers.filter((t) => t.userId !== user.id);
  const names = lead ? new Map((await db.user.findMany({ where: { id: { in: others.map((t) => t.userId) } } })).map((u) => [u.id, u.name])) : null;
  return (
    <Shell user={user}>
      <PageTitle
        sub="Time against target for a piece or a stage"
        actions={
          manage && (
            <Link href="/timer/setup" className="btn-secondary">
              Pieces and targets
            </Link>
          )
        }
      >
        Timer
      </PageTitle>
      {mine ? (
        <RunningTimer key={mine.id} run={mine} serverNow={serverNow} reasons={types.filter((t) => t.kind === "DOWNTIME").map((t) => ({ id: t.id, name: t.name }))} />
      ) : stats.length ? (
        <StartTimer standards={stats.map((s) => ({ id: s.id, name: s.name, targetMinutes: s.targetMinutes }))} />
      ) : (
        <NoStandards manage={manage} />
      )}
      {lead && (
        <>
          <h2 className="mb-2 mt-8 text-xl font-bold">Running in the shop ({others.length})</h2>
          {others.length === 0 && <Empty>No other timers running.</Empty>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((t) => (
              <div key={t.id}>
                <TimerTile run={{ ...t, who: names?.get(t.userId) }} serverNow={serverNow} />
                {manage && (
                  <div className="mt-1 text-right">
                    <SmallAction type="timer.cancel" payload={{ runId: t.id }} label="Discard" tone="neutral" confirm="Discard this timer? It won't be counted." />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </Shell>
  );
}
