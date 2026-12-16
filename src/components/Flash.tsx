"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { postAction, type ActionResponse } from "@/lib/client/queue";

type Undo = { type: string; payload: unknown } | undefined;
type FlashState = { ok: boolean; message: string; queued?: boolean; undo?: Undo } | null;
const Ctx = createContext<{ show: (r: ActionResponse) => void; run: (type: string, payload: unknown) => Promise<ActionResponse> }>({
  show: () => {},
  run: async () => ({ ok: false, message: "" }),
});

/**
 * UI-6: every action confirms with a full-screen green check for 1 second,
 * then leaves a 10-second undo bar when the action can be undone.
 */
export function FlashProvider({ children }: { children: React.ReactNode }) {
  const [flash, setFlash] = useState<FlashState>(null);
  const [undoBar, setUndoBar] = useState<FlashState>(null);
  const timers = useRef<number[]>([]);

  const show = useCallback((r: ActionResponse) => {
    timers.current.forEach((t) => clearTimeout(t));
    const undo = (r.data?.undo as Undo) ?? undefined;
    setFlash({ ok: r.ok, message: r.message, queued: r.queued, undo });
    setUndoBar(null);
    timers.current = [
      window.setTimeout(() => {
        setFlash(null);
        if (undo && r.ok && !r.queued) setUndoBar({ ok: true, message: r.message, undo });
      }, r.ok ? 1200 : 2600),
      window.setTimeout(() => setUndoBar(null), 11_000),
    ];
  }, []);

  const run = useCallback(
    async (type: string, payload: unknown) => {
      const r = await postAction(type, payload);
      show(r);
      return r;
    },
    [show],
  );

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  return (
    <Ctx.Provider value={{ show, run }}>
      {children}
      {flash && (
        <div
          role="status"
          onClick={() => setFlash(null)}
          className={`fixed inset-0 z-[100] flex flex-col items-center justify-center p-8 text-center text-white ${flash.ok ? (flash.queued ? "bg-amber-600" : "bg-ready") : "bg-hold"}`}
        >
          <div className="text-[120px] leading-none">{flash.ok ? (flash.queued ? "⏳" : "✓") : "!"}</div>
          <div className="mt-4 max-w-xl text-2xl font-semibold">{flash.message}</div>
        </div>
      )}
      {undoBar?.undo && (
        <div className="fixed inset-x-0 bottom-24 z-[90] mx-auto flex w-[min(95vw,560px)] items-center justify-between gap-3 rounded-xl bg-slate-900 px-5 py-3 text-white shadow-xl">
          <span className="truncate">{undoBar.message}</span>
          <button
            className="min-h-[56px] rounded-lg bg-white px-5 font-bold text-slate-900"
            onClick={async () => {
              const u = undoBar.undo!;
              setUndoBar(null);
              show(await postAction(u.type, u.payload));
            }}
          >
            Undo
          </button>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useFlash() {
  return useContext(Ctx);
}
