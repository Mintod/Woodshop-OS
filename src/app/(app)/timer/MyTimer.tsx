"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFlash } from "@/components/Flash";
import { AndonButton } from "@/components/AndonButton";
import { TimerTile, useServerNow, type TimerTileRun } from "@/components/TimerTile";
import { workedSeconds } from "@/lib/timerClock";

type Std = { id: string; name: string; targetMinutes: number | null };
const secondary = "floor-btn border-2 border-slate-300 bg-white";

function useAct() {
  const { run } = useFlash();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    act: async (type: string, payload: unknown) => {
      setBusy(true);
      const r = await run(type, payload);
      setBusy(false);
      router.refresh();
      return r;
    },
  };
}

export function StartTimer({ standards }: { standards: Std[] }) {
  const { act, busy } = useAct();
  const [id, setId] = useState("");
  const [q, setQ] = useState("");
  const [pieces, setPieces] = useState("1");
  const [jobRef, setJobRef] = useState("");
  const shown = standards.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase()));
  const n = Math.round(Number(pieces));
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">What are you working on?</h2>
      {standards.length > 12 && <input className="input min-h-[56px]" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={id === s.id}
            onClick={() => setId(s.id)}
            className={`min-h-[72px] rounded-xl p-3 text-lg font-semibold ${id === s.id ? "bg-raw text-white" : "border-2 border-slate-300 bg-white"}`}
          >
            {s.name}
            <span className="block text-base font-normal">{s.targetMinutes ? `${s.targetMinutes} min each` : "No target yet"}</span>
          </button>
        ))}
      </div>
      <div className="grid max-w-xl grid-cols-2 gap-3">
        <label>
          <span className="label">How many pieces?</span>
          <input className="input min-h-[56px] text-xl font-bold" type="number" inputMode="numeric" min={1} max={1000} value={pieces} onChange={(e) => setPieces(e.target.value)} />
        </label>
        <label>
          <span className="label">Job (optional)</span>
          <input className="input min-h-[56px]" maxLength={40} value={jobRef} onChange={(e) => setJobRef(e.target.value)} />
        </label>
      </div>
      <button type="button" disabled={!id || !(n >= 1) || busy} className="floor-btn bg-ready text-white disabled:opacity-40" onClick={() => act("timer.start", { standardId: id, pieces: n, jobRef: jobRef.trim() || null })}>
        ▶ Start
      </button>
    </section>
  );
}

export function RunningTimer({ run, serverNow, reasons }: { run: TimerTileRun; serverNow: string; reasons: { id: string; name: string }[] }) {
  const { act, busy } = useAct();
  const now = useServerNow(serverNow);
  const [finishing, setFinishing] = useState(false);
  const [minutes, setMinutes] = useState("");
  const [reason, setReason] = useState<string | null>(null);
  const worked = Math.round(Number(minutes));
  const over = run.targetMinutes && worked > run.targetMinutes ? worked - run.targetMinutes : 0;

  if (finishing)
    return (
      <section className="card space-y-4">
        <h2 className="text-2xl font-bold">Finish: {run.name}</h2>
        <label className="block max-w-xs">
          <span className="label">Minutes worked. Fix it if you forgot to pause.</span>
          <input className="input min-h-[60px] text-2xl font-bold" type="number" inputMode="numeric" min={1} max={10000} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        {over > 0 && reasons.length > 0 && (
          <div>
            <h3 className="mb-2 text-lg font-bold">{over} min over target. What got in the way? (optional)</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {reasons.map((r) => (
                <button key={r.id} type="button" aria-pressed={reason === r.id} onClick={() => setReason(reason === r.id ? null : r.id)} className={`min-h-[64px] rounded-xl p-2 font-semibold ${reason === r.id ? "bg-raw text-white" : "border-2 border-slate-300 bg-white"}`}>
                  {r.name}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-slate-600">Picking one adds the lost time to Quality, so it can get fixed.</p>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" className={secondary} onClick={() => setFinishing(false)}>
            Back
          </button>
          <button
            type="button"
            disabled={!(worked >= 1) || busy}
            className="floor-btn bg-ready text-white disabled:opacity-40"
            onClick={async () => {
              const r = await act("timer.finish", { runId: run.id, minutes: worked, reasonId: over > 0 ? reason : null });
              if (r.ok) setFinishing(false);
            }}
          >
            ✓ Done
          </button>
        </div>
      </section>
    );

  return (
    <section className="space-y-3">
      <TimerTile run={run} serverNow={serverNow} size="hero" />
      <div className="grid gap-2 sm:grid-cols-2">
        {run.pausedAt ? (
          <button type="button" disabled={busy} className="floor-btn bg-raw text-white" onClick={() => act("timer.resume", { runId: run.id })}>
            ▶ Keep going
          </button>
        ) : (
          <button type="button" disabled={busy} className={secondary} onClick={() => act("timer.pause", { runId: run.id })}>
            ❚❚ Pause
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          className="floor-btn bg-ready text-white"
          onClick={() => {
            setMinutes(String(Math.max(1, Math.round(workedSeconds(run, now) / 60))));
            setReason(null);
            setFinishing(true);
          }}
        >
          ✓ Finish
        </button>
      </div>
      <AndonButton context={{ locationText: run.name }} />
      <button type="button" disabled={busy} className="min-h-[56px] w-full text-slate-600 underline" onClick={() => window.confirm("Throw this timer away? It won't be counted.") && act("timer.cancel", { runId: run.id })}>
        Started by mistake
      </button>
    </section>
  );
}

export function NoStandards({ manage }: { manage: boolean }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-600">
      Nothing to time yet.{" "}
      {manage ? (
        <Link href="/timer/setup" className="font-semibold text-raw underline">
          Add your pieces or stages
        </Link>
      ) : (
        "A lead or manager adds the pieces first."
      )}
    </p>
  );
}
