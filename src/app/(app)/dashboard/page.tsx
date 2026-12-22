import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { boardData } from "@/lib/board";
import { db } from "@/lib/db";
import { outputDays, shopToday, type OutputDay } from "@/lib/output";
import { problemLine, problemsFor } from "@/lib/quality";
import { Shell, PageTitle } from "@/components/Shell";
import { ExportLink } from "@/components/ExportLink";
import { Board } from "@/components/Board";
import { TrendChart } from "@/components/TrendChart";
import { Empty } from "@/components/ui";
import { formatMeasure, type TrendFormat } from "@/lib/outputFormat";

const RANGES = [14, 30, 90];
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" });
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });

type Measure = { key: "pieces" | "dollarsPerHour" | "minutesPerPiece"; title: string; sub: string; format: TrendFormat; kind: "bar" | "line"; lowerIsBetter?: boolean };
const MEASURES: Measure[] = [
  { key: "pieces", title: "Pieces finished", sub: "Each day, higher is better", format: "count", kind: "bar" },
  { key: "dollarsPerHour", title: "$ per labor hour", sub: "Value finished ÷ labor hours, higher is better", format: "dollars", kind: "line" },
  { key: "minutesPerPiece", title: "Minutes per piece", sub: "Labor time ÷ pieces, lower is better", format: "minutes", kind: "line", lowerIsBetter: true },
];

/** Screen 5: production numbers against target, then what needs attention right now. */
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const user = await requireUser("dashboard.view");
  const sp = await searchParams;
  const range = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const f = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  const today = shopToday(f.timeZone);
  const [initial, days, { problems }] = await Promise.all([boardData(user.facilityId), outputDays(db, user.facilityId, today, range), problemsFor(db, user.facilityId, range)]);
  const last = days[days.length - 1];
  const canEnter = user.perms.has("output.enter");
  return (
    <Shell user={user}>
      <PageTitle
        sub={user.facilityName}
        actions={
          <>
            {last && <ExportLink user={user} kind="dashboard" days={range} />}
            {canEnter && (
              <Link href="/dashboard/enter" className="btn">
                {last?.date === today ? "Edit today's numbers" : "Enter today's numbers"}
              </Link>
            )}
          </>
        }
      >
        Dashboard
      </PageTitle>

      <nav aria-label="Date range" className="mb-4 flex gap-2">
        {RANGES.map((r) => (
          <Link key={r} href={`/dashboard?days=${r}`} aria-current={r === range ? "page" : undefined} className={r === range ? "btn" : "btn-secondary"}>
            {r} days
          </Link>
        ))}
      </nav>

      {!last ? (
        <Empty>
          No production numbers in the last {range} days.{" "}
          {canEnter ? "Enter pieces, people and hours at the end of each day and the charts fill in here." : "A lead or manager enters them at the end of each day."}
        </Empty>
      ) : (
        <>
          <h2 className="mb-2 text-xl font-bold">{last.date === today ? "Today" : `Last entered: ${longDay(last.date)}`}</h2>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            {MEASURES.map((m) => (
              <Tile key={m.key} m={m} day={last} />
            ))}
          </div>
          {last.note && <p className="card mb-4">📝 {last.note}</p>}
          <div className="mb-4 grid gap-4 lg:grid-cols-3">
            {MEASURES.map((m) => (
              <TrendChart key={m.key} title={m.title} sub={m.sub} format={m.format} kind={m.kind} points={days.map((d) => ({ date: d.date, value: d[m.key], target: d.targets[m.key] }))} />
            ))}
          </div>
          <details className="card mb-8">
            <summary className="cursor-pointer py-2 font-semibold">Every day&apos;s numbers ({days.length})</summary>
            <div className="overflow-x-auto">
              <table className="table tabular-nums">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Pieces</th>
                    <th>Target</th>
                    <th>People</th>
                    <th>Hours</th>
                    <th>Value</th>
                    <th>$ / hour</th>
                    <th>Target</th>
                    <th>Min / piece</th>
                    <th>Target</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {[...days].reverse().map((d) => (
                    <tr key={d.date}>
                      <td className="whitespace-nowrap">
                        {canEnter ? (
                          <Link href={`/dashboard/enter?date=${d.date}`} className="font-semibold text-raw underline">
                            {shortDay(d.date)}
                          </Link>
                        ) : (
                          shortDay(d.date)
                        )}
                      </td>
                      <td>{d.pieces}</td>
                      <td>{formatMeasure(d.targets.pieces, "count")}</td>
                      <td>{d.people}</td>
                      <td>{d.hours}</td>
                      <td>{formatMeasure(d.dollars, "dollars")}</td>
                      <td>{formatMeasure(d.dollarsPerHour, "dollars")}</td>
                      <td>{formatMeasure(d.targets.dollarsPerHour, "dollars")}</td>
                      <td>{formatMeasure(d.minutesPerPiece, "minutes")}</td>
                      <td>{formatMeasure(d.targets.minutesPerPiece, "minutes")}</td>
                      <td>{d.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}

      <h2 className="mb-2 mt-8 text-xl font-bold">Top 3 problems</h2>
      {problems.length === 0 ? (
        <Empty>No open quality problems in the last {range} days.</Empty>
      ) : (
        <ol className="divide-y rounded-xl bg-white">
          {problems.slice(0, 3).map((p, i) => (
            <li key={p.typeId}>
              <Link href={`/quality${range === 90 ? "?days=90" : ""}`} className="flex flex-wrap items-baseline gap-x-3 p-3 hover:bg-slate-50">
                <b className="text-xl text-slate-500">{i + 1}</b>
                <b className="text-lg">{p.name}</b>
                <span className="text-slate-600">{problemLine(p)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}

      <h2 className="mb-2 mt-8 text-xl font-bold">Right now in the shop</h2>
      <Board initial={initial} />
    </Shell>
  );
}

function Tile({ m, day }: { m: Measure; day: OutputDay }) {
  const value = day[m.key];
  const target = day.targets[m.key];
  const met = value !== null && target !== null ? (m.lowerIsBetter ? value <= target : value >= target) : null;
  return (
    <div className="card">
      <div className="text-slate-600">{m.title}</div>
      <div className="text-4xl font-bold">{formatMeasure(value, m.format)}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {met !== null && <span className={`pill text-sm ${met ? "bg-green-100 text-green-900" : "bg-amber-100 text-amber-900"}`}>{met ? "✓ On target" : "⚠ Missed target"}</span>}
        <span className="text-sm text-slate-600">{value === null ? "Not enough entered" : target === null ? "No target set" : `Target ${formatMeasure(target, m.format)}`}</span>
      </div>
    </div>
  );
}
