"use client";
import { useState } from "react";
import { useFlash } from "./Flash";

const CATS = [
  { key: "MATERIAL", label: "Out of material", icon: "📦" },
  { key: "MACHINE", label: "Machine issue", icon: "⚙️" },
  { key: "QUALITY", label: "Quality question", icon: "🔍" },
  { key: "HELP", label: "Need help / info", icon: "🙋" },
  { key: "SAFETY", label: "Safety", icon: "⚠️" },
] as const;

/** AND-1/AND-3: red Andon button, 2 taps, context auto-filled from the current page. */
export function AndonButton({ context, compact }: { context?: { machineId?: string; workCenterId?: string; locationText?: string }; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const { run } = useFlash();
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={compact ? "flex min-h-[64px] flex-1 flex-col items-center justify-center rounded-xl bg-hold px-2 text-sm font-bold text-white" : "floor-btn bg-hold text-white"}
      >
        <span className={compact ? "text-2xl" : "mr-2"}>🚨</span>{compact ? "Andon" : "Andon: get help now"}
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={() => setOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 text-2xl font-bold">What do you need?</h2>
            <div className="grid gap-2">
              {CATS.map((c) => (
                <button
                  key={c.key}
                  className="floor-btn justify-start bg-red-50 text-left text-hold ring-2 ring-hold"
                  onClick={async () => {
                    setOpen(false);
                    await run("andon.raise", { category: c.key, ...context });
                  }}
                >
                  <span className="mr-3">{c.icon}</span>
                  {c.label}
                </button>
              ))}
              <button className="min-h-[64px] text-lg text-slate-600 underline" onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
