/** Timer math shared by the server, the timer page and the TV board. */
export type RunClock = { startedAt: string | Date; pausedAt: string | Date | null; pausedSeconds: number; targetMinutes: number | null };
export type TimerStatus = "green" | "yellow" | "red" | "paused" | "none";

const ms = (d: string | Date) => new Date(d).getTime();

/** Share of the target after which the timer turns yellow. */
export const WARN_AT = 0.8;

export function workedSeconds(r: RunClock, now: number) {
  const end = r.pausedAt ? ms(r.pausedAt) : now;
  return Math.max(0, Math.floor((end - ms(r.startedAt)) / 1000) - r.pausedSeconds);
}

export function timerStatus(r: RunClock, now: number): TimerStatus {
  if (r.pausedAt) return "paused";
  if (!r.targetMinutes) return "none";
  const share = workedSeconds(r, now) / (r.targetMinutes * 60);
  return share > 1 ? "red" : share >= WARN_AT ? "yellow" : "green";
}

export const STATUS_LOOK: Record<TimerStatus, { label: string; cls: string }> = {
  green: { label: "✓ On track", cls: "bg-green-700 text-white" },
  yellow: { label: "◷ Almost at target", cls: "bg-amber-300 text-slate-900" },
  red: { label: "⚠ Over target", cls: "bg-hold text-white" },
  paused: { label: "❚❚ Paused", cls: "bg-slate-300 text-slate-900" },
  none: { label: "Timing, no target", cls: "bg-blue-700 text-white" },
};

export function clock(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
