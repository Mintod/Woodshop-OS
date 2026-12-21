import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { STARTER_SKILLS, addStarterSkills, levelFromMachine, setLevel, setWantsToLearn, trainingData } from "@/lib/training";
import { coverage } from "@/lib/trainingLevels";
import { makeShop, makeUser } from "./helpers";

describe("training matrix", () => {
  it("rates cover", () => {
    expect([coverage(0, 2), coverage(1, 2), coverage(2, 3), coverage(2, 2), coverage(1, 1)]).toEqual(["none", "one", "short", "ok", "ok"]);
  });

  it("starts from machines and keeps the qualified list in step both ways", async () => {
    const shop = await makeShop();
    const lead = await makeUser(shop, "Lee", ["TEAM_LEAD"]);
    const sam = await makeUser(shop, "Sam", ["BUILDER"]);
    await db.machineQualification.create({ data: { machineId: shop.machine.id, userId: sam.id, level: "QUALIFIED" } });
    await addStarterSkills(db, lead);
    await addStarterSkills(db, lead); // a second tap adds nothing
    const get = async () => (await trainingData(db, shop.facility.id)).skills;
    expect(await get()).toHaveLength(STARTER_SKILLS.length + 1);
    const belt = async () => (await get()).find((s) => s.machineId === shop.machine.id)!;
    expect((await belt()).able).toEqual([sam.id]);
    expect((await belt()).coverage).toBe("one");

    const qual = () => db.machineQualification.findUnique({ where: { machineId_userId: { machineId: shop.machine.id, userId: lead.id } } });
    const id = (await belt()).id;
    await setLevel(db, lead, id, lead.id, 4);
    expect((await qual())?.level).toBe("TRAINER");
    expect((await belt()).coverage).toBe("ok");
    await setLevel(db, lead, id, lead.id, 2);
    expect((await qual())?.level).toBe("IN_TRAINING");
    await levelFromMachine(db, lead.id, shop.machine.id, lead.id, "IN_TRAINING");
    expect((await belt()).levels.get(lead.id)?.level).toBe(2); // not knocked back to 1
    await levelFromMachine(db, lead.id, shop.machine.id, lead.id, "NONE");
    expect((await belt()).levels.get(lead.id)?.level).toBe(0);
    await setLevel(db, lead, id, lead.id, 0);
    expect(await qual()).toBeNull();
  });

  it("clears a request to learn once the person can do it, ignores people who left, and stays in the facility", async () => {
    const shop = await makeShop();
    const other = await makeShop();
    const lead = await makeUser(shop, "Lee", ["TEAM_LEAD"]);
    const sam = await makeUser(shop, "Sam", ["BUILDER"]);
    const stranger = await makeUser(other, "Kim", ["TEAM_LEAD"]);
    const skill = await db.skill.create({ data: { companyId: shop.company.id, facilityId: shop.facility.id, name: "Joinery" } });
    const get = async () => (await trainingData(db, shop.facility.id)).skills[0];
    await setWantsToLearn(db, sam, skill.id, true);
    expect((await get()).levels.get(sam.id)).toEqual({ level: 0, wantsToLearn: true });
    await setLevel(db, lead, skill.id, sam.id, 3);
    expect((await get()).levels.get(sam.id)).toEqual({ level: 3, wantsToLearn: false });
    await expect(setLevel(db, stranger, skill.id, sam.id, 4)).rejects.toThrow("facility");
    await expect(setLevel(db, lead, skill.id, stranger.id, 4)).rejects.toThrow("facility");
    await expect(setLevel(db, lead, skill.id, sam.id, 5)).rejects.toThrow("0 to 4");
    await db.user.update({ where: { id: sam.id }, data: { active: false } });
    expect((await get()).coverage).toBe("none");
  });
});
