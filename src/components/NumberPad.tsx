"use client";
import { useState } from "react";

/** UI-4: number pad for every quantity, with quick presets (STK-2). */
export function NumberPad({
  initial = "",
  presets = [1, 5, 10],
  unit,
  allowDecimal = false,
  submitLabel = "Save",
  onSubmit,
}: {
  initial?: string;
  presets?: number[];
  unit?: string;
  allowDecimal?: boolean;
  submitLabel?: string;
  onSubmit: (n: number) => void | Promise<void>;
}) {
  const [v, setV] = useState(initial);
  const press = (k: string) => {
    if (k === "⌫") return setV((s) => s.slice(0, -1));
    if (k === "." && (!allowDecimal || v.includes("."))) return;
    setV((s) => (s === "0" && k !== "." ? k : s + k).slice(0, 8));
  };
  const n = Number(v);
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="mb-3 flex items-baseline justify-end gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-5xl font-bold tabular-nums">
        {v || <span className="text-slate-300">0</span>}
        {unit && <span className="text-xl font-normal text-slate-500">{unit}</span>}
      </div>
      {presets.length > 0 && (
        <div className="mb-3 grid grid-cols-3 gap-2">
          {presets.map((p) => (
            <button key={p} className="min-h-[64px] rounded-xl bg-slate-200 text-2xl font-semibold" onClick={() => setV(String(p))}>
              {p}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", allowDecimal ? "." : "", "0", "⌫"].map((k, i) =>
          k ? (
            <button key={i} className="min-h-[72px] rounded-xl border-2 border-slate-300 bg-white text-3xl font-semibold active:bg-slate-200" onClick={() => press(k)}>
              {k}
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <button className="floor-btn mt-3 bg-ready text-white disabled:opacity-50" disabled={v === "" || !Number.isFinite(n)} onClick={() => onSubmit(n)}>
        {submitLabel}
      </button>
    </div>
  );
}
