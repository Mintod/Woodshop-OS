import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { performAction } from "@/lib/actions";
import { runEscalations } from "@/lib/tasks";
import { ticketPriority } from "@/lib/maintenance";
import { makeShop, makeUser } from "./helpers";

describe("machine issues (MNT-1..6)", () => {
  it("priority comes from criticality x can-it-run", () => {
    expect(ticketPriority("A", "NO")).toBe("URGENT");
    expect(ticketPriority("B", "NO")).toBe("HIGH");
    expect(ticketPriority("A", "CARE")).toBe("HIGH");
    expect(ticketPriority("C", "YES")).toBe("LOW");
  });

  it("can't-run sets the machine Down, notifies maintenance, and completing brings it back", async () => {
    const s = await makeShop();
    const builder = await makeUser(s, "Builder", ["BUILDER"]);
    const tech = await makeUser(s, "Tech", ["MAINT_TECH"], ["MAINT"]);
    const mgr = await makeUser(s, "Mgr", ["SHOP_MANAGER"], ["MANAGERS"]);
    const r = await performAction(builder, "machine.report", { machineId: s.machine.id, issue: "Belt tracking off", canRun: "NO" });
    expect(r.ok).toBe(true);
    expect((await db.machine.findUniqueOrThrow({ where: { id: s.machine.id } })).status).toBe("DOWN");
    const ticket = await db.maintenanceTicket.findUniqueOrThrow({ where: { id: r.data!.ticketId as string } });
    expect(ticket.priority).toBe("URGENT");
    expect(ticket.downtimeStart).not.toBeNull();
    expect(await db.notification.count({ where: { userId: tech.id, channel: "push" } })).toBe(1);
    expect(await db.notification.count({ where: { userId: mgr.id } })).toBe(1); // urgent → manager too

    await performAction(tech, "ticket.status", { ticketId: ticket.id, status: "IN_PROGRESS" });
    await performAction(tech, "ticket.status", { ticketId: ticket.id, status: "COMPLETED", causeCode: "Wear", laborMinutes: 30 });
    const done = await db.maintenanceTicket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(done.downtimeEnd).not.toBeNull();
    expect((await db.machine.findUniqueOrThrow({ where: { id: s.machine.id } })).status).toBe("RUNNING");
    expect(await db.task.count({ where: { sourceId: ticket.id, status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } } })).toBe(0);
    expect(await db.notification.count({ where: { userId: builder.id } })).toBeGreaterThanOrEqual(2); // reporter kept informed
  });

  it("flags the third report of the same issue in 90 days", async () => {
    const s = await makeShop();
    const b = await makeUser(s, "B", ["BUILDER"]);
    for (let i = 0; i < 3; i++) await performAction(b, "machine.report", { machineId: s.machine.id, issue: "Snipe", canRun: "YES" });
    const t = await db.maintenanceTicket.findMany({ where: { machineId: s.machine.id }, orderBy: { number: "asc" } });
    expect(t.map((x) => x.repeatFlag)).toEqual([false, false, true]);
  });
});

describe("andon (AND-1..5)", () => {
  it("raises to the responder group and escalates to leads at 5 min, managers at 30 min", async () => {
    const s = await makeShop();
    const b = await makeUser(s, "B", ["BUILDER"]);
    const handler = await makeUser(s, "H", ["MATERIAL_HANDLER"], ["MATERIAL"]);
    const lead = await makeUser(s, "L", ["TEAM_LEAD"], ["LEADS"]);
    const mgr = await makeUser(s, "M", ["SHOP_MANAGER"], ["MANAGERS"]);
    const r = await performAction(b, "andon.raise", { category: "MATERIAL", machineId: s.machine.id });
    const andonId = r.data!.andonId as string;
    expect(await db.notification.count({ where: { userId: handler.id } })).toBe(1);

    const t0 = Date.now();
    await runEscalations(new Date(t0 + 4 * 60_000));
    expect(await db.notification.count({ where: { userId: lead.id } })).toBe(0);
    await runEscalations(new Date(t0 + 6 * 60_000));
    expect(await db.notification.count({ where: { userId: lead.id } })).toBe(1);
    await runEscalations(new Date(t0 + 7 * 60_000)); // idempotent
    expect(await db.notification.count({ where: { userId: lead.id } })).toBe(1);
    await runEscalations(new Date(t0 + 31 * 60_000));
    expect(await db.notification.count({ where: { userId: mgr.id } })).toBe(1);
    expect((await db.andonCall.findUniqueOrThrow({ where: { id: andonId } })).escalationLevel).toBe(2);

    await performAction(handler, "andon.ack", { andonId });
    await performAction(handler, "andon.resolve", { andonId, cause: "Material not stocked" });
    const a = await db.andonCall.findUniqueOrThrow({ where: { id: andonId } });
    expect(a.status).toBe("RESOLVED");
    expect(a.acknowledgedById).toBe(handler.id);
  });

  it("acknowledged andon does not escalate on the unacked rule", async () => {
    const s = await makeShop();
    const b = await makeUser(s, "B", ["BUILDER"]);
    const handler = await makeUser(s, "H", ["MATERIAL_HANDLER"], ["MATERIAL"]);
    const lead = await makeUser(s, "L", ["TEAM_LEAD"], ["LEADS"]);
    const r = await performAction(b, "andon.raise", { category: "MATERIAL" });
    await performAction(handler, "andon.ack", { andonId: r.data!.andonId });
    await runEscalations(new Date(Date.now() + 6 * 60_000));
    expect(await db.notification.count({ where: { userId: lead.id } })).toBe(0);
  });
});

describe("task claim (TSK-4)", () => {
  it("first person to claim gets it; others are told who has it", async () => {
    const s = await makeShop();
    const b = await makeUser(s, "B", ["BUILDER"]);
    const h1 = await makeUser(s, "Ann", ["MATERIAL_HANDLER"], ["MATERIAL"]);
    const h2 = await makeUser(s, "Bob", ["MATERIAL_HANDLER"], ["MATERIAL"]);
    await performAction(b, "bin.signal", { binId: s.binA.id });
    const task = await db.task.findFirstOrThrow({ where: { facilityId: s.facility.id, type: "kanban" } });
    expect((await performAction(h1, "task.claim", { taskId: task.id })).ok).toBe(true);
    const r = await performAction(h2, "task.claim", { taskId: task.id });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Ann already has it/);
  });
});
