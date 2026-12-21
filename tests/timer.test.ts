import { describe, expect, it } from "vitest";
import { performAction } from "@/lib/actions";
import { boardData } from "@/lib/board";
import { db } from "@/lib/db";
import { qualityTypes } from "@/lib/quality";
import { activeRun, standardStats } from "@/lib/timer";
import { clock, timerStatus, workedSeconds } from "@/lib/timerClock";
import { makeShop, makeUser } from "./helpers";

const t0 = Date.parse("2026-01-05T12:00:00Z");
const min = (n: number) => t0 + n * 60000;

describe("productivity timer", () => {
  it("goes green, yellow, red, and stops while paused", () => {
    const r = { startedAt: new Date(t0), pausedAt: null, pausedSeconds: 0, targetMinutes: 60 };
    expect([10, 47, 48, 60, 61].map((m) => timerStatus(r, min(m)))).toEqual(["green", "green", "yellow", "yellow", "red"]);
    expect(timerStatus({ ...r, targetMinutes: null }, min(500))).toBe("none");
    const paused = { ...r, pausedAt: new Date(min(20)) };
    expect(timerStatus(paused, min(300))).toBe("paused");
    expect(workedSeconds(paused, min(300))).toBe(1200);
    expect(workedSeconds({ ...r, pausedSeconds: 600 }, min(30))).toBe(1200);
    expect(clock(3725)).toBe("1:02:05");
  });

  it("runs start to finish, one per person, and logs why it ran over", async () => {
    const shop = await makeShop();
    const other = await makeShop();
    const sam = await makeUser(shop, "Sam", ["BUILDER"]);
    const pat = await makeUser(shop, "Pat", ["BUILDER"]);
    const lead = await makeUser(shop, "Lee", ["TEAM_LEAD"]);
    const std = await db.workStandard.create({ data: { companyId: shop.company.id, facilityId: shop.facility.id, name: "Nightstand", targetMinutes: 30 } });
    const foreign = await db.workStandard.create({ data: { companyId: other.company.id, facilityId: other.facility.id, name: "Bunk" } });
    const start = { standardId: std.id, pieces: 2, jobRef: "A1" };

    await expect(performAction(sam, "timer.start", { ...start, standardId: foreign.id })).rejects.toThrow("Pick what");
    // Two taps at once: exactly one wins
    const taps = await Promise.allSettled([performAction(sam, "timer.start", start), performAction(sam, "timer.start", start)]);
    expect(taps.map((t) => t.status).sort()).toEqual(["fulfilled", "rejected"]);
    const run = (await activeRun(db, sam.id, shop.facility.id))!;
    expect(run.targetMinutes).toBe(60);

    const board = await boardData(shop.facility.id);
    expect(board.timers).toHaveLength(1);
    expect(JSON.stringify(board.timers)).not.toContain(sam.id);

    await performAction(sam, "timer.pause", { runId: run.id });
    await performAction(sam, "timer.resume", { runId: run.id });
    await expect(performAction(pat, "timer.finish", { runId: run.id, minutes: 5 })).rejects.toThrow("someone else's");
    const reason = (await qualityTypes(db, shop.company.id, shop.facility.id)).find((x) => x.name === "Waiting on material")!;
    await performAction(sam, "timer.finish", { runId: run.id, minutes: 80, reasonId: reason.id });
    expect(await db.qualityEntry.findFirst({ where: { typeId: reason.id } })).toMatchObject({ minutesLost: 20, jobRef: "A1", note: "From the timer: Nightstand" });
    await expect(performAction(sam, "timer.finish", { runId: run.id, minutes: 5 })).rejects.toThrow("already stopped");

    await performAction(pat, "timer.start", { standardId: std.id, pieces: 1 });
    const second = (await activeRun(db, pat.id, shop.facility.id))!;
    await expect(performAction(sam, "timer.cancel", { runId: second.id })).rejects.toThrow("someone else's");
    await performAction(lead, "timer.cancel", { runId: second.id });

    const [s] = await standardStats(db, shop.facility.id, 90);
    expect(s).toMatchObject({ runs: 1, pieces: 2, averageMinutes: 40, onTarget: 0 });
  });

  it("uses the device's time only for actions replayed from the offline queue", async () => {
    const shop = await makeShop();
    const sam = await makeUser(shop, "Sam", ["BUILDER"]);
    const std = await db.workStandard.create({ data: { companyId: shop.company.id, facilityId: shop.facility.id, name: "Bench" } });
    const hourAgo = new Date(Date.now() - 3600_000).toISOString();
    const age = async () => Date.now() - (await activeRun(db, sam.id, shop.facility.id))!.startedAt.getTime();
    await performAction(sam, "timer.start", { standardId: std.id, pieces: 1 }, { deviceTime: hourAgo });
    expect(await age()).toBeLessThan(60_000);
    await performAction(sam, "timer.cancel", { runId: (await activeRun(db, sam.id, shop.facility.id))!.id });
    await performAction(sam, "timer.start", { standardId: std.id, pieces: 1 }, { deviceTime: hourAgo, offline: true });
    expect(await age()).toBeGreaterThan(3_500_000);
  });
});
