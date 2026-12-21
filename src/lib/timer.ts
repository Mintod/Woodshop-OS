import type { DbLike, Tx } from "./db";
import { workedSeconds } from "./timerClock";

const LIVE = { finishedAt: null, cancelledAt: null } as const;
type Who = { id: string; companyId: string; facilityId: string };

export class TimerError extends Error {}

export function activeRun(db: DbLike, userId: string, facilityId: string) {
  return db.timerRun.findFirst({ where: { userId, facilityId, ...LIVE }, include: { standard: true } });
}

export async function startRun(tx: Tx, user: Who, p: { standardId: string; pieces: number; jobRef?: string | null }, at: Date) {
  const std = await tx.workStandard.findFirst({ where: { id: p.standardId, facilityId: user.facilityId, archivedAt: null } });
  if (!std) throw new TimerError("Pick what you're working on");
  // Two quick taps, or two tablets, must not start two timers for one person.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`timer:${user.id}`}))`;
  if (await activeRun(tx, user.id, user.facilityId)) throw new TimerError("You already have a timer running. Finish it first.");
  return tx.timerRun.create({
    data: {
      companyId: user.companyId,
      facilityId: user.facilityId,
      standardId: std.id,
      pieces: p.pieces,
      targetMinutes: std.targetMinutes ? std.targetMinutes * p.pieces : null,
      jobRef: p.jobRef ?? null,
      userId: user.id,
      startedAt: at,
    },
    include: { standard: true },
  });
}

/** Load a live run; only its owner may change it, or a lead when `lead` is set. */
async function liveRun(tx: Tx, user: Who, runId: string, lead = false) {
  const r = await tx.timerRun.findFirst({ where: { id: runId, facilityId: user.facilityId } });
  if (!r) throw new TimerError("Timer not found");
  if (r.userId !== user.id && !lead) throw new TimerError("That's someone else's timer");
  if (r.finishedAt || r.cancelledAt) throw new TimerError("That timer is already stopped");
  return r;
}

export async function pauseRun(tx: Tx, user: Who, runId: string, at: Date) {
  const r = await liveRun(tx, user, runId);
  return r.pausedAt ? r : tx.timerRun.update({ where: { id: r.id }, data: { pausedAt: at } });
}

export async function resumeRun(tx: Tx, user: Who, runId: string, at: Date) {
  const r = await liveRun(tx, user, runId);
  if (!r.pausedAt) return r;
  const gap = Math.max(0, Math.round((at.getTime() - r.pausedAt.getTime()) / 1000));
  return tx.timerRun.update({ where: { id: r.id }, data: { pausedAt: null, pausedSeconds: r.pausedSeconds + gap } });
}

/** Finish with the minutes the builder confirmed, or the clock's when left alone. */
export async function finishRun(tx: Tx, user: Who, runId: string, minutes: number | null | undefined, at: Date) {
  const r = await liveRun(tx, user, runId);
  const worked = minutes ?? Math.max(1, Math.round(workedSeconds(r, at.getTime()) / 60));
  return tx.timerRun.update({ where: { id: r.id }, data: { finishedAt: at, workedMinutes: worked } });
}

export async function cancelRun(tx: Tx, user: Who, runId: string, lead: boolean, at: Date) {
  const r = await liveRun(tx, user, runId, lead);
  return tx.timerRun.update({ where: { id: r.id }, data: { cancelledAt: at } });
}

/** Everything being timed right now, longest running first. */
export async function runningTimers(db: DbLike, facilityId: string) {
  const runs = await db.timerRun.findMany({ where: { facilityId, ...LIVE }, include: { standard: true }, orderBy: { startedAt: "asc" } });
  return runs.map((r) => ({
    id: r.id,
    userId: r.userId,
    name: r.standard.name,
    pieces: r.pieces,
    jobRef: r.jobRef,
    startedAt: r.startedAt.toISOString(),
    pausedAt: r.pausedAt?.toISOString() ?? null,
    pausedSeconds: r.pausedSeconds,
    targetMinutes: r.targetMinutes,
  }));
}

/** Baseline per piece or stage over the last `days`. Deliberately has no names in it. */
export async function standardStats(db: DbLike, facilityId: string, days: number) {
  const since = new Date(Date.now() - days * 86400000);
  const standards = await db.workStandard.findMany({
    where: { facilityId, archivedAt: null },
    include: { runs: { where: { finishedAt: { gte: since }, cancelledAt: null }, select: { pieces: true, workedMinutes: true, targetMinutes: true } } },
    orderBy: { name: "asc" },
  });
  return standards.map((s) => {
    const pieces = s.runs.reduce((n, r) => n + r.pieces, 0);
    const minutes = s.runs.reduce((n, r) => n + (r.workedMinutes ?? 0), 0);
    const timed = s.runs.filter((r) => r.targetMinutes);
    return {
      id: s.id,
      name: s.name,
      targetMinutes: s.targetMinutes,
      runs: s.runs.length,
      pieces,
      averageMinutes: pieces ? minutes / pieces : null,
      onTarget: timed.length ? timed.filter((r) => (r.workedMinutes ?? 0) <= r.targetMinutes!).length / timed.length : null,
    };
  });
}
