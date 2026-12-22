import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { crumbsFor } from "@/lib/crumbs";
import { db } from "@/lib/db";
import { canExport, EXPORTS, exportSheets, shopTime, type ExportKind } from "@/lib/exports";
import { navFor } from "@/lib/nav";
import { permissionsFor } from "@/lib/permissions";
import { linkableSop, liveSop } from "@/lib/sop";
import { qualityTypes } from "@/lib/quality";
import { workbook } from "@/lib/xlsx";
import { makeShop, makeUser } from "./helpers";

describe("trail", () => {
  const admin = navFor(permissionsFor(["ADMIN"]));
  const trail = (p: string, name?: string, groups = admin) => crumbsFor(p, groups, name).map((c) => (c.href ? `${c.label}(${c.href})` : c.label)).join(" > ");
  it("names each step and links all but the last", () => {
    expect(trail("/")).toBe("");
    expect(trail("/kanban")).toBe("Home(/) > Kanban");
    expect(trail("/kanban/abc/design", "Screws")).toBe("Home(/) > Kanban(/kanban) > Screws(/kanban/abc) > Design card");
    expect(trail("/quality/new")).toBe("Home(/) > Quality(/quality) > Log a problem");
    expect(trail("/stock/take")).toBe("Home(/) > Inventory(/inventory) > Take quantity");
    expect(trail("/s/BIN-1", "Screws, bin A")).toBe("Home(/) > Scan(/scan) > Screws, bin A");
    expect(trail("/import")).toBe("Home(/) > Inventory(/inventory) > Import");
  });
  it("doesn't link a section the person can't open", () => {
    expect(trail("/people/x", "Sam", navFor(permissionsFor(["BUILDER"])))).toBe("Home(/) > Sam");
  });
});

describe("Excel files", () => {
  it("writes text, numbers and dates a spreadsheet reader gets back unchanged", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xlsx-"));
    const file = path.join(dir, "t.xlsx");
    fs.writeFileSync(file, workbook([{ name: "A & B", columns: [["Text", 10], ["N", 5], ["Day", 12], ["Time", 18]], rows: [["=1+1 <b> \"q\" é 🪵\u0001", 2.5, { d: "2026-12-21" }, { t: "2026-12-21T18:30" }], [null, 0]] }]));
    const xml = execFileSync("unzip", ["-p", file, "xl/worksheets/sheet1.xml"]).toString();
    expect(xml).toContain("=1+1 &lt;b&gt; &quot;q&quot; é 🪵</t>");
    expect(xml).not.toContain("<f>");
    expect(xml).toContain('<c r="B2"><v>2.5</v></c>');
    expect(xml).toContain('<c r="C2" s="2"><v>46377</v></c>');
    expect(xml).toContain('<c r="B3"><v>0</v></c>');
    fs.rmSync(dir, { recursive: true });
  });

  it("puts times on the shop's clock", () => {
    expect(shopTime(new Date("2026-12-22T01:05:00Z"), "America/New_York")).toEqual({ t: "2026-12-21T20:05" });
    expect(shopTime(new Date("2026-12-22T05:00:00Z"), "America/New_York")).toEqual({ t: "2026-12-22T00:00" });
  });

  it("is for leads and the office, stays in one facility, and keeps names out of timer files", async () => {
    const kinds = Object.keys(EXPORTS) as ExportKind[];
    expect(kinds.filter((k) => canExport(permissionsFor(["BUILDER"]), k))).toEqual([]);
    expect(kinds.filter((k) => canExport(permissionsFor(["TEAM_LEAD"]), k))).toEqual(kinds);
    expect(canExport(permissionsFor(["PURCHASER"]), "timer")).toBe(false);

    const shop = await makeShop();
    const other = await makeShop();
    const lead = await makeUser(shop, "Lee Lead", ["TEAM_LEAD"]);
    const buyer = await makeUser(shop, "Bo Buyer", ["PURCHASER"]);
    const own = { companyId: shop.company.id, facilityId: shop.facility.id };
    const std = await db.workStandard.create({ data: { ...own, name: "Nightstand" } });
    await db.timerRun.create({ data: { ...own, standardId: std.id, userId: lead.id, finishedAt: new Date(), workedMinutes: 40 } });
    const [type] = await qualityTypes(db, own.companyId, own.facilityId);
    await db.qualityEntry.create({ data: { ...own, typeId: type.id, minutesLost: 15, loggedById: lead.id } });
    await db.replenishmentRequest.create({ data: { companyId: other.company.id, facilityId: other.facility.id, itemId: other.item.id, locationId: other.loc.id, qty: 1 } });
    const text = async (u: typeof lead, k: ExportKind) => JSON.stringify((await exportSheets(db, u, k, 30)).sheets);

    for (const k of kinds) expect((await exportSheets(db, lead, k, 30)).sheets.length).toBeGreaterThan(0);
    const timer = await text(lead, "timer");
    expect(timer).toContain("Nightstand");
    expect(timer).not.toContain("Lee Lead");
    expect(await text(lead, "quality")).toContain("Lee Lead");
    expect(await text(buyer, "quality")).not.toContain("Lee Lead");
    const kanban = (await exportSheets(db, lead, "kanban", 30)).sheets;
    expect(kanban[0].rows).toHaveLength(1);
    expect(kanban[1].rows).toHaveLength(0);
    const inv = (await exportSheets(db, lead, "inventory", 30)).sheets[0].rows;
    expect(inv).toHaveLength(1);
    expect(inv[0][4]).toBe(200);
  });
});

describe("SOP on a kanban card", () => {
  it("only links this shop's SOPs, and only shows active published ones", async () => {
    const shop = await makeShop();
    const other = await makeShop();
    const who = { companyId: shop.company.id, facilityId: shop.facility.id };
    const mine = await db.sop.create({ data: { ...who, title: "Order screws" } });
    const theirs = await db.sop.create({ data: { companyId: other.company.id, facilityId: other.facility.id, title: "Other" } });
    expect(await linkableSop(db, who, mine.id)).toBe(mine.id);
    expect(await linkableSop(db, who, theirs.id)).toBeNull();
    expect(await linkableSop(db, who, null)).toBeNull();
    expect(liveSop({ archivedAt: null, versions: [] })).toBeNull();
    expect(liveSop({ archivedAt: new Date(), versions: [1] })).toBeNull();
    expect(liveSop({ archivedAt: null, versions: [1] })).toBeTruthy();
  });
});
