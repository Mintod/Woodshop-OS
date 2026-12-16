import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { onHand } from "@/lib/inventory";
import { performAction } from "@/lib/actions";
import { makeShop, makeUser } from "./helpers";

describe("two-bin kanban (KAN-2..5)", () => {
  it("one tap signals, re-scan does not duplicate, restock adds the bin qty and closes the task", async () => {
    const s = await makeShop();
    const builder = await makeUser(s, "Builder", ["BUILDER"]);
    const handler = await makeUser(s, "Handler", ["MATERIAL_HANDLER"], ["MATERIAL"]);

    const r1 = await performAction(builder, "bin.signal", { binId: s.binA.id });
    expect(r1.ok).toBe(true);
    const bin = await db.kanbanBin.findUniqueOrThrow({ where: { id: s.binA.id } });
    expect(bin.status).toBe("SIGNALED");

    const r2 = await performAction(builder, "bin.signal", { code: s.qrA.shortId.toLowerCase() });
    expect(r2.data?.already).toBe(true);
    expect(r2.message).toMatch(/Already signaled by Builder/);
    expect(await db.replenishmentRequest.count({ where: { kanbanBinId: s.binA.id } })).toBe(1);

    const task = await db.task.findFirstOrThrow({ where: { type: "kanban", facilityId: s.facility.id } });
    expect(await db.notification.count({ where: { userId: handler.id, taskId: task.id } })).toBe(1);

    // builders can't restock
    await expect(performAction(builder, "bin.restock", { binId: s.binA.id })).rejects.toThrow(/permission/);

    const r3 = await performAction(handler, "bin.restock", { binId: s.binA.id });
    expect(r3.ok).toBe(true);
    expect(await onHand(db, s.item.id, s.loc.id)).toBe(300);
    expect((await db.kanbanBin.findUniqueOrThrow({ where: { id: s.binA.id } })).status).toBe("IN_USE");
    expect((await db.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe("DONE");
    const req = await db.replenishmentRequest.findFirstOrThrow({ where: { kanbanBinId: s.binA.id } });
    expect(req.status).toBe("RESTOCKED");
  });

  it("both bins signaled makes the request urgent and alerts team leads (KAN-4)", async () => {
    const s = await makeShop();
    const builder = await makeUser(s, "Builder", ["BUILDER"]);
    const lead = await makeUser(s, "Lead", ["TEAM_LEAD"], ["LEADS"]);
    await performAction(builder, "bin.signal", { binId: s.binA.id });
    const r = await performAction(builder, "bin.signal", { binId: s.binB.id });
    expect(r.data?.urgent).toBe(true);
    const reqs = await db.replenishmentRequest.findMany({ where: { kanbanBin: { kanbanCardId: s.card.id } } });
    expect(reqs.every((x) => x.urgent)).toBe(true);
    const n = await db.notification.findFirstOrThrow({ where: { userId: lead.id } });
    expect(n.urgent).toBe(true);
    expect(n.title).toMatch(/BOTH BINS EMPTY/);
  });

  it("undo cancels the request and puts the bin back in use", async () => {
    const s = await makeShop();
    const builder = await makeUser(s, "Builder", ["BUILDER"]);
    const r = await performAction(builder, "bin.signal", { binId: s.binA.id });
    const u = await performAction(builder, "bin.undo", { requestId: r.data!.requestId });
    expect(u.ok).toBe(true);
    expect((await db.kanbanBin.findUniqueOrThrow({ where: { id: s.binA.id } })).status).toBe("IN_USE");
    expect((await db.task.findFirstOrThrow({ where: { sourceId: r.data!.requestId as string } })).status).toBe("CANCELLED");
  });
});

describe("offline sync idempotency (DAT-4, QR-12)", () => {
  it("replaying the same client id never creates a second transaction", async () => {
    const s = await makeShop();
    const builder = await makeUser(s, "Builder", ["BUILDER"]);
    const clientId = crypto.randomUUID();
    const a = await performAction(builder, "stock.take", { itemId: s.item.id, locationId: s.loc.id, qty: 5 }, { clientId, deviceTime: new Date().toISOString(), offline: true });
    const b = await performAction(builder, "stock.take", { itemId: s.item.id, locationId: s.loc.id, qty: 5 }, { clientId, offline: true });
    expect(a.ok && b.ok).toBe(true);
    expect(b.duplicate).toBe(true);
    expect(await onHand(db, s.item.id, s.loc.id)).toBe(195);
    const t = await db.inventoryTransaction.findFirstOrThrow({ where: { itemId: s.item.id, type: "ISSUE" } });
    expect(t.deviceTime).not.toBeNull();
  });
});

describe("facility scope and permissions (ORG-1, 2.2)", () => {
  it("rejects acting on another facility's bin", async () => {
    const s1 = await makeShop();
    const s2 = await makeShop();
    const builder2 = await makeUser(s2, "Other", ["BUILDER"]);
    await expect(performAction(builder2, "bin.signal", { binId: s1.binA.id })).rejects.toThrow(/another facility/);
  });

  it("rejects actions the role does not allow", async () => {
    const s = await makeShop();
    const builder = await makeUser(s, "Builder", ["BUILDER"]);
    await expect(performAction(builder, "stock.adjust", { itemId: s.item.id, locationId: s.loc.id, qty: 5, note: "x" })).rejects.toThrow(/permission/);
    await expect(performAction(builder, "andon.ack", { andonId: crypto.randomUUID() })).rejects.toThrow(/permission/);
  });

  it("writes the audit log with who did it", async () => {
    const s = await makeShop();
    const builder = await makeUser(s, "Builder", ["BUILDER"]);
    const { runAsActor } = await import("@/lib/context");
    await runAsActor({ userId: builder.id, companyId: builder.companyId }, () => performAction(builder, "bin.signal", { binId: s.binA.id }));
    const log = await db.auditLog.findFirst({ where: { tableName: "KanbanBin", recordId: s.binA.id, action: "update" } });
    expect(log?.userId).toBe(builder.id);
  });
});
