import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { postTxn, onHand, ledgerOnHand } from "@/lib/inventory";
import { performAction } from "@/lib/actions";
import { makeShop, makeUser } from "./helpers";

describe("inventory ledger (DAT-1, STK-5, QR-13)", () => {
  it("keeps the cached balance equal to the sum of the ledger", async () => {
    const s = await makeShop();
    const base = { companyId: s.company.id, facilityId: s.facility.id, itemId: s.item.id, locationId: s.loc.id };
    await postTxn(db, { ...base, qtyDelta: -15, type: "ISSUE" });
    await postTxn(db, { ...base, qtyDelta: 7.5, type: "RETURN" });
    await postTxn(db, { ...base, qtyDelta: -2.25, type: "SCRAP" });
    expect(await onHand(db, s.item.id, s.loc.id)).toBeCloseTo(190.25);
    expect(await ledgerOnHand(db, s.item.id, s.loc.id)).toBeCloseTo(190.25);
  });

  it("applies concurrent deltas without losing any (no overwrite)", async () => {
    const s = await makeShop();
    const base = { companyId: s.company.id, facilityId: s.facility.id, itemId: s.item.id, locationId: s.loc.id };
    await Promise.all(Array.from({ length: 10 }, () => db.$transaction((tx) => postTxn(tx, { ...base, qtyDelta: -1, type: "ISSUE" }))));
    expect(await onHand(db, s.item.id, s.loc.id)).toBe(190);
  });

  it("count posts the variance as a delta", async () => {
    const s = await makeShop();
    const lead = await makeUser(s, "Lead", ["TEAM_LEAD"]);
    const r = await performAction(lead, "stock.count", { itemId: s.item.id, locationId: s.loc.id, counted: 180 });
    expect(r.data?.variance).toBe(-20);
    expect(await onHand(db, s.item.id, s.loc.id)).toBe(180);
  });

  it("transfer moves stock between locations", async () => {
    const s = await makeShop();
    const to = await db.location.create({ data: { companyId: s.company.id, facilityId: s.facility.id, code: `${s.loc.code}-B`, name: "B" } });
    const h = await makeUser(s, "Handler", ["MATERIAL_HANDLER"]);
    await performAction(h, "stock.transfer", { itemId: s.item.id, fromLocationId: s.loc.id, toLocationId: to.id, qty: 50 });
    expect(await onHand(db, s.item.id, s.loc.id)).toBe(150);
    expect(await onHand(db, s.item.id, to.id)).toBe(50);
  });

  it("ledger rows cannot be edited or deleted (database trigger)", async () => {
    const s = await makeShop();
    const t = await db.inventoryTransaction.findFirstOrThrow({ where: { itemId: s.item.id } });
    await expect(db.inventoryTransaction.update({ where: { id: t.id }, data: { note: "tamper" } })).rejects.toThrow(/append-only/);
  });
});

describe("min/max replenishment (STK-1)", () => {
  it("creates one request for max - on hand when stock drops to min", async () => {
    const s = await makeShop();
    const item = await db.item.create({ data: { companyId: s.company.id, code: "LAC", name: "Lacquer", category: "Finishing materials", uom: "pail", stockingType: "MIN_MAX" } });
    await db.itemLocation.create({ data: { companyId: s.company.id, facilityId: s.facility.id, itemId: item.id, locationId: s.loc.id, minQty: new Prisma.Decimal(1), maxQty: new Prisma.Decimal(4) } });
    const builder = await makeUser(s, "B", ["BUILDER"]);
    await performAction(builder, "stock.receive" as never, {}).catch(() => {}); // builders cannot receive
    const base = { companyId: s.company.id, facilityId: s.facility.id, itemId: item.id, locationId: s.loc.id };
    await postTxn(db, { ...base, qtyDelta: 3, type: "RECEIVE" });
    await performAction(builder, "stock.take", { itemId: item.id, locationId: s.loc.id, qty: 1 });
    expect(await db.replenishmentRequest.count({ where: { itemId: item.id } })).toBe(0);
    await performAction(builder, "stock.take", { itemId: item.id, locationId: s.loc.id, qty: 1 });
    await performAction(builder, "stock.take", { itemId: item.id, locationId: s.loc.id, qty: 1 });
    const reqs = await db.replenishmentRequest.findMany({ where: { itemId: item.id } });
    expect(reqs).toHaveLength(1);
    expect(Number(reqs[0].qty)).toBe(3); // max 4 - on hand 1
    expect(await db.task.count({ where: { sourceId: reqs[0].id } })).toBe(1);
  });
});
