import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { navFor } from "@/lib/nav";
import { outputDays, outputInput, saveOutput, saveTargets, shopToday, targetsInput } from "@/lib/output";
import { permissionsFor } from "@/lib/permissions";
import { makeShop, makeUser } from "./helpers";

const back = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

describe("daily output", () => {
  it("uses the shop's clock for today, and survives a bad time zone", () => {
    const lateEvening = new Date("2026-12-22T03:30:00Z");
    expect(shopToday("America/New_York", lateEvening)).toBe("2026-12-21");
    expect(shopToday("UTC", lateEvening)).toBe("2026-12-22");
    expect(shopToday("Not/AZone", lateEvening)).toBe("2026-12-21");
  });

  it("checks what was typed", () => {
    const ok = { date: "2026-12-21", pieces: "12", people: "6", hours: "48", dollars: "", note: "" };
    expect(outputInput.parse(ok)).toEqual({ date: "2026-12-21", pieces: 12, people: 6, hours: 48, dollars: null, note: null });
    expect(outputInput.safeParse({ ...ok, pieces: "" }).error?.issues[0].message).toBe("Enter the number of pieces");
    for (const bad of [{ pieces: "1.5" }, { pieces: "-1" }, { hours: "0" }, { people: "0" }, { date: "2026-02-31" }, { dollars: "abc" }]) {
      expect(outputInput.safeParse({ ...ok, ...bad }).success).toBe(false);
    }
    expect(targetsInput.parse({ pieces: "", dollarsPerHour: "95", minutesPerPiece: "" })).toEqual({ pieces: null, dollarsPerHour: 95, minutesPerPiece: null });
  });

  it("works out the rates, replaces a corrected day, and keeps past targets", async () => {
    const shop = await makeShop();
    const other = await makeShop();
    const lead = await makeUser(shop, "Lead", ["TEAM_LEAD"]);
    const today = shopToday("America/New_York");
    const day = { pieces: 12, people: 6, hours: 48, dollars: 4800, note: null };

    await saveTargets(db, lead, { pieces: 10, dollarsPerHour: 90, minutesPerPiece: 250 });
    await saveOutput(db, lead, { ...day, date: back(today, 1) });
    await saveOutput(db, lead, { ...day, date: today, pieces: 0, dollars: null });
    await saveTargets(db, lead, { pieces: 15, dollarsPerHour: null, minutesPerPiece: null });
    await saveOutput(db, lead, { ...day, date: back(today, 1), pieces: 16 });

    const days = await outputDays(db, shop.facility.id, today, 14);
    expect(days).toHaveLength(2);
    expect(days[0]).toMatchObject({ pieces: 16, dollarsPerHour: 100, minutesPerPiece: 180, targets: { pieces: 10, dollarsPerHour: 90, minutesPerPiece: 250 } });
    expect(days[1]).toMatchObject({ pieces: 0, dollarsPerHour: null, minutesPerPiece: null, targets: { pieces: 15, dollarsPerHour: null, minutesPerPiece: null } });
    expect(await outputDays(db, shop.facility.id, today, 1)).toHaveLength(1);
    expect(await outputDays(db, other.facility.id, today, 14)).toEqual([]);
    await expect(saveOutput(db, lead, { ...day, date: back(today, -1) })).rejects.toThrow("future");
  });

  it("keeps the numbers and admin pages away from builders", () => {
    const builder = permissionsFor(["BUILDER"]);
    expect(builder.has("output.enter")).toBe(false);
    expect(navFor(builder)[0].items.map((i) => i.label)).toEqual(["Kanban", "SOPs", "Andon", "Timer", "Quality", "Training"]);
    expect(navFor(builder).map((g) => g.title)).toEqual(["Main tools", "Shop"]);
    expect(navFor(permissionsFor(["TEAM_LEAD"]))[0].items[0].label).toBe("Dashboard");
    expect(permissionsFor(["TEAM_LEAD"]).has("output.enter")).toBe(true);
    expect(navFor(permissionsFor(["ADMIN"])).map((g) => g.title)).toEqual(["Main tools", "Shop", "Admin"]);
  });
});
