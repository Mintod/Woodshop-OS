"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import { formatMeasure } from "@/lib/outputFormat";
import { saveDailyTargets, saveDay, type SaveState } from "../actions";

type Day = { pieces: string; people: string; hours: string; dollars: string; note: string };

function Result({ state }: { state: SaveState }) {
  if (!state) return null;
  return (
    <p role="status" className={`rounded-lg p-3 font-semibold ${state.ok ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900"}`}>
      {state.ok ? "✓ " : ""}
      {state.message}
      {state.ok && (
        <Link href="/dashboard" className="ml-3 underline">
          See the dashboard
        </Link>
      )}
    </p>
  );
}

const big = "input min-h-[60px] text-2xl font-bold";

/** The end-of-day numbers. Works out the two rates as you type. */
export function DayForm({ date, today, exists, initial }: { date: string; today: string; exists: boolean; initial: Day }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveDay, null);
  const [v, setV] = useState(initial);
  const set = (k: keyof Day) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const hours = Number(v.hours);
  const perHour = v.dollars.trim() && hours > 0 ? Number(v.dollars) / hours : null;
  const perPiece = Number(v.pieces) > 0 && hours > 0 ? (hours * 60) / Number(v.pieces) : null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault(); // submitting this way keeps what was typed if the save is refused
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="card space-y-4"
    >
      <div>
        <label className="label" htmlFor="date">
          Day
        </label>
        <input id="date" name="date" type="date" required max={today} value={date} className={big} onChange={(e) => e.target.value && router.push(`/dashboard/enter?date=${e.target.value}`)} />
        {exists && <p className="mt-1 text-sm text-slate-600">This day already has numbers. Saving replaces them.</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="pieces">
            Pieces finished
          </label>
          <input id="pieces" name="pieces" type="number" inputMode="numeric" min={0} step={1} required className={big} value={v.pieces} onChange={set("pieces")} />
        </div>
        <div>
          <label className="label" htmlFor="people">
            People working
          </label>
          <input id="people" name="people" type="number" inputMode="numeric" min={1} step={1} required className={big} value={v.people} onChange={set("people")} />
        </div>
        <div>
          <label className="label" htmlFor="hours">
            Total labor hours
          </label>
          <input id="hours" name="hours" type="number" inputMode="decimal" min={0.01} step="any" required className={big} value={v.hours} onChange={set("hours")} />
          <p className="mt-1 text-sm text-slate-600">Everyone added together. 6 people for 8 hours is 48.</p>
        </div>
        <div>
          <label className="label" htmlFor="dollars">
            Value finished, $ (optional)
          </label>
          <input id="dollars" name="dollars" type="number" inputMode="decimal" min={0} step="any" className={big} value={v.dollars} onChange={set("dollars")} />
          <p className="mt-1 text-sm text-slate-600">Sales value of the finished pieces.</p>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="note">
          What helped or got in the way? (optional)
        </label>
        <textarea id="note" name="note" maxLength={500} rows={2} className="input py-2" value={v.note} onChange={set("note")} />
      </div>
      <p className="rounded-lg bg-slate-100 p-3">
        <b>{formatMeasure(perHour, "dollars")}</b> per labor hour · <b>{formatMeasure(perPiece, "minutes")}</b> per piece
      </p>
      <Result state={state} />
      <button className="btn min-h-[60px] w-full text-xl" disabled={pending}>
        {pending ? "Saving…" : "Save the day"}
      </button>
    </form>
  );
}

export function TargetForm({ initial }: { initial: { pieces: string; dollarsPerHour: string; minutesPerPiece: string } }) {
  const [state, action, pending] = useActionState(saveDailyTargets, null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="card space-y-3"
    >
      <h2 className="text-xl font-bold">Daily targets</h2>
      <p className="text-sm text-slate-600">Used from today on. Past days keep the target they had. Leave blank for no target.</p>
      {(
        [
          ["pieces", "Pieces per day, at least"],
          ["dollarsPerHour", "$ per labor hour, at least"],
          ["minutesPerPiece", "Minutes per piece, at most"],
        ] as const
      ).map(([k, label]) => (
        <div key={k}>
          <label className="label" htmlFor={`t-${k}`}>
            {label}
          </label>
          <input id={`t-${k}`} name={k} type="number" inputMode="decimal" min={0.01} step="any" className="input" defaultValue={initial[k]} />
        </div>
      ))}
      <Result state={state} />
      <button className="btn-secondary w-full" disabled={pending}>
        {pending ? "Saving…" : "Save targets"}
      </button>
    </form>
  );
}
