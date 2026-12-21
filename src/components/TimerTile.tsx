"use client";
import { useEffect, useState } from "react";
import { STATUS_LOOK, clock, timerStatus, workedSeconds, type RunClock } from "@/lib/timerClock";

/** Ticks once a second on the server's clock, so a tablet with the wrong time still shows the right count. */
export function useServerNow(serverNow: string) {
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now();
    const tick = () => setNow(Date.now() + offset);
    tick();
    const iv = window.setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [serverNow]);
  return now;
}

export type TimerTileRun = RunClock & { id: string; name: string; pieces: number; jobRef: string | null; who?: string | null };

/** One running job as a colored block. The status is written out, never color alone. */
export function TimerTile({ run, serverNow, size = "md" }: { run: TimerTileRun; serverNow: string; size?: "md" | "tv" | "hero" }) {
  const now = useServerNow(serverNow);
  const status = timerStatus(run, now);
  const look = STATUS_LOOK[status];
  const secs = workedSeconds(run, now);
  const hero = size === "hero";
  const time = hero ? "text-7xl sm:text-8xl" : size === "tv" ? "text-5xl" : "text-3xl";
  const text = hero ? "text-xl" : size === "tv" ? "text-2xl" : "text-base";
  return (
    <div className={`rounded-2xl ${hero ? "p-6 text-center" : "p-4"} ${look.cls}`}>
      <div className={`font-bold ${hero ? "text-2xl" : size === "tv" ? "text-3xl" : "text-lg"}`}>
        {run.name}
        {run.pieces > 1 ? ` × ${run.pieces}` : ""}
      </div>
      <div className={`font-black tabular-nums ${time}`}>{clock(secs)}</div>
      <div className={`font-semibold ${text}`}>
        {look.label}
        {run.targetMinutes ? ` · target ${clock(run.targetMinutes * 60)}` : ""}
      </div>
      {(run.jobRef || run.who) && <div className={text}>{[run.jobRef ? `Job ${run.jobRef}` : null, run.who].filter(Boolean).join(" · ")}</div>}
    </div>
  );
}
