import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { designedCards } from "@/lib/cardPrint";
import { DEFAULT_DESIGN, binsToPrint, cardInches, inkOn, readDesign, sheetLayout } from "@/lib/cardDesign";
import { makeShop } from "./helpers";

describe("kanban card designer (KAN-9)", () => {
  it("keeps valid saved settings and drops bad ones", () => {
    const d = readDesign({ color: "#16a34a", size: "4x6", qrSize: "huge", fields: ["part", "nope"], title: "Screws" });
    expect(d.color).toBe("#16a34a");
    expect(d.size).toBe("4x6");
    expect(d.qrSize).toBe(DEFAULT_DESIGN.qrSize);
    expect(d.fields).toEqual(DEFAULT_DESIGN.fields);
    expect(d.title).toBe("Screws");
    expect(readDesign(null)).toEqual(DEFAULT_DESIGN);
  });

  it("lays cards out on letter paper", () => {
    expect(sheetLayout({ size: "3x5", orientation: "landscape" })).toMatchObject({ cols: 2, rows: 2, rotate: true });
    expect(sheetLayout({ size: "2x4", orientation: "landscape" })).toMatchObject({ cols: 2, rows: 5, top: 0.5, cutLines: false });
    expect(sheetLayout({ size: "4x6", orientation: "landscape" })).toMatchObject({ cols: 1, rows: 2 });
    expect(sheetLayout({ size: "5x8", orientation: "landscape" })).toMatchObject({ cols: 1, rows: 2 });
    expect(cardInches({ size: "3x5", orientation: "portrait" })).toEqual({ w: 3, h: 5 });
    expect(inkOn("#eab308")).toBe("#111111");
    expect(inkOn("#1d4ed8")).toBe("#ffffff");
    expect(binsToPrint({ perBin: false }, [1, 2])).toEqual([1]);
  });

  it("gives every bin its own reorder QR and uses the card's saved design", async () => {
    const s = await makeShop();
    await db.kanbanCard.update({ where: { id: s.card.id }, data: { design: { color: "#dc2626", title: "Custom title" } } });
    const [c] = await designedCards(s.company.id, s.facility.id, [s.card.id]);
    expect(c.design.color).toBe("#dc2626");
    expect(c.design.title).toBe("Custom title");
    expect(c.design.size).toBe(DEFAULT_DESIGN.size);
    expect(c.faces.map((f) => f.binLabel)).toEqual(["A", "B"]);
    expect(c.faces[0].shortId).toBe(s.qrA.shortId);
    expect(c.faces[0].qrSvg).toContain("<svg");
    expect(c.faces[0].values.location).toBe(s.loc.code);
  });
});

describe("kanban card locations before shelves are set up", () => {
  it("creates typed or blank locations once and shows the typed words on the card", async () => {
    const s = await makeShop();
    const { findOrCreateLocation } = await import("@/lib/locations");
    const tbd = await findOrCreateLocation(db, s.company.id, s.facility.id, "");
    expect(tbd.code).toBe("TBD");
    expect((await findOrCreateLocation(db, s.company.id, s.facility.id, "  ")).id).toBe(tbd.id);
    const shelf = await findOrCreateLocation(db, s.company.id, s.facility.id, "hw shelf 2");
    expect(shelf.code).toBe("HW-SHELF-2");
    expect(await db.qrCode.count({ where: { recordId: shelf.id, type: "LOC" } })).toBe(1);

    await db.kanbanCard.update({ where: { id: s.card.id }, data: { locationId: tbd.id } });
    let [c] = await designedCards(s.company.id, s.facility.id, [s.card.id]);
    expect(c.faces[0].values.location).toBe("Not set yet");
    await db.kanbanCard.update({ where: { id: s.card.id }, data: { locationNote: "Hardware shelf, top left" } });
    [c] = await designedCards(s.company.id, s.facility.id, [s.card.id]);
    expect(c.faces[0].values.location).toBe("Hardware shelf, top left");
    expect(c.locationCode).toBe("TBD");
  });
});
