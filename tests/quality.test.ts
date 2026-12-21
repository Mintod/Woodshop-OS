import { describe, expect, it } from "vitest";
import { performAction } from "@/lib/actions";
import { db } from "@/lib/db";
import { fmtMinutes, problemsFor, qualityTypes, rankProblems } from "@/lib/quality";
import { makeShop, makeUser } from "./helpers";

const entry = (typeId: string, minutesLost: number, materialCost: number | null = null, createdAt = new Date("2026-01-10")) => ({ typeId, pieces: 1, minutesLost, materialCost, createdAt, type: { name: typeId, kind: "DEFECT" } });

describe("quality tool", () => {
  it("ranks by minutes, or by cost once an hourly cost is set", () => {
    const list = [entry("slow", 60), entry("costly", 5, 500), entry("often", 30), entry("often", 30)];
    expect(rankProblems(list, new Map(), null).map((p) => p.name)).toEqual(["often", "slow", "costly"]);
    const byCost = rankProblems(list, new Map(), 60);
    expect(byCost.map((p) => p.name)).toEqual(["costly", "often", "slow"]);
    expect(byCost[0].cost).toBe(505);
  });

  it("drops a solved problem and flags it when it comes back", () => {
    const solved = new Map([["run", new Date("2026-01-15")]]);
    expect(rankProblems([entry("run", 60)], solved, null)).toEqual([]);
    const [p] = rankProblems([entry("run", 60), entry("run", 10, null, new Date("2026-01-20"))], solved, null);
    expect(p).toMatchObject({ count: 1, minutes: 10, cameBack: true });
  });

  it("formats time", () => {
    expect([fmtMinutes(45), fmtMinutes(60), fmtMinutes(130)]).toEqual(["45 min", "1 h", "2 h 10 min"]);
  });

  it("lets a builder log and undo their own entry, inside their own facility only", async () => {
    const shop = await makeShop();
    const other = await makeShop();
    const builder = await makeUser(shop, "Sam", ["BUILDER"]);
    const mate = await makeUser(shop, "Pat", ["BUILDER"]);
    const lead = await makeUser(shop, "Lee", ["TEAM_LEAD"]);
    const types = await qualityTypes(db, shop.company.id, shop.facility.id);
    expect((await qualityTypes(db, shop.company.id, shop.facility.id)).length).toBe(types.length);
    const foreign = (await qualityTypes(db, other.company.id, other.facility.id))[0];

    const log = (typeId: string) => performAction(builder, "quality.log", { typeId, minutesLost: 30, photo: "data:image/png;base64,iVBORw0KGgo=" });
    const a = await log(types[0].id);
    await log(types[1].id);
    await expect(log(foreign.id)).rejects.toThrow("another facility");
    const foreignDept = await db.department.findFirstOrThrow({ where: { facilityId: other.facility.id } });
    await expect(performAction(builder, "quality.log", { typeId: types[0].id, minutesLost: 5, foundInId: foreignDept.id })).rejects.toThrow("another facility");

    const undo = a.data!.undo as { type: string; payload: { entryId: string } };
    expect((await db.qualityEntry.findUniqueOrThrow({ where: { id: undo.payload.entryId } })).photoId).toBeTruthy();
    await expect(performAction(mate, undo.type, undo.payload)).rejects.toThrow("Only a lead");
    await performAction(builder, undo.type, undo.payload);
    expect((await problemsFor(db, shop.facility.id, 30)).problems.map((p) => p.typeId)).toEqual([types[1].id]);

    await db.qualityFix.create({ data: { companyId: shop.company.id, facilityId: shop.facility.id, typeId: types[1].id, note: "New fence stop", solvedById: lead.id } });
    expect((await problemsFor(db, shop.facility.id, 30)).problems).toEqual([]);
    expect((await problemsFor(db, other.facility.id, 30)).entries).toEqual([]);
  });
});
