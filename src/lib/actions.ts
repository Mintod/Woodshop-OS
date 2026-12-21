import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db, type Tx } from "./db";
import type { SessionUser } from "./auth";
import type { Permission } from "./permissions";
import { signalBin, undoSignal, restockBin, setRequestStatus, fulfillRequest } from "./kanban";
import { postTxn, onHand } from "./inventory";
import { reportIssue, setTicketStatus } from "./maintenance";
import { raiseAndon, acknowledgeAndon, resolveAndon } from "./andon";
import { claimTask, closeTasksForSource, createTask } from "./tasks";
import { sopFeedback } from "./sop";
import { normalizeCode } from "./qr";
import { deliverPendingPush } from "./push";
import { TimerError, cancelRun, finishRun, pauseRun, resumeRun, startRun } from "./timer";

/**
 * Every floor action goes through this one dispatcher, online or replayed from the offline
 * queue. Each call carries a client-generated UUID so retries never duplicate (DAT-4, QR-12).
 */

const id = z.string().uuid();
const qty = z.coerce.number().finite();
const photo = z.string().startsWith("data:image/").max(3_000_000).optional().nullable();

export const ACTION_SCHEMAS = {
  "bin.signal": z.object({ binId: id.optional(), code: z.string().max(60).optional() }),
  "bin.undo": z.object({ requestId: id }),
  "bin.restock": z.object({ binId: id.optional(), code: z.string().max(60).optional() }),
  "request.status": z.object({ requestId: id, status: z.enum(["PICKING", "ORDERED", "RECEIVED", "CANCELLED"]) }),
  "request.fulfill": z.object({ requestId: id, qty: qty.positive().optional().nullable() }),
  "stock.take": z.object({ itemId: id, locationId: id, qty: qty.positive(), jobRef: z.string().max(40).optional().nullable() }),
  "stock.return": z.object({ itemId: id, locationId: id, qty: qty.positive() }),
  "stock.receive": z.object({ itemId: id, locationId: id, qty: qty.positive(), note: z.string().max(500).optional().nullable() }),
  "stock.count": z.object({ itemId: id, locationId: id, counted: qty.min(0) }),
  "stock.adjust": z.object({ itemId: id, locationId: id, qty, note: z.string().min(1).max(500) }),
  "stock.transfer": z.object({ itemId: id, fromLocationId: id, toLocationId: id, qty: qty.positive() }),
  "machine.report": z.object({ machineId: id, issue: z.string().min(1).max(500), canRun: z.enum(["YES", "CARE", "NO"]), photo }),
  "ticket.status": z.object({
    ticketId: id,
    status: z.enum(["ASSIGNED", "IN_PROGRESS", "WAITING_PARTS", "COMPLETED", "VERIFIED", "CANCELLED"]),
    assignedToId: id.optional().nullable(),
    causeCode: z.string().max(100).optional().nullable(),
    fixNotes: z.string().max(2000).optional().nullable(),
    laborMinutes: z.coerce.number().int().min(0).optional().nullable(),
  }),
  "andon.raise": z.object({
    category: z.enum(["MATERIAL", "MACHINE", "QUALITY", "HELP", "SAFETY"]),
    machineId: id.optional().nullable(),
    workCenterId: id.optional().nullable(),
    locationText: z.string().max(120).optional().nullable(),
    note: z.string().max(500).optional().nullable(),
  }),
  "andon.ack": z.object({ andonId: id }),
  "andon.resolve": z.object({ andonId: id, cause: z.string().max(200).optional().nullable() }),
  "task.claim": z.object({ taskId: id }),
  "task.done": z.object({ taskId: id }),
  "sop.ack": z.object({ versionId: id }),
  "sop.feedback": z.object({ sopId: id, note: z.string().min(1).max(1000) }),
  "kaizen.submit": z.object({
    problem: z.string().min(1).max(1000),
    wasteType: z.string().max(40).optional().nullable(),
    idea: z.string().max(2000).optional().nullable(),
    area: z.string().max(120).optional().nullable(),
    photo,
  }),
  "quality.log": z.object({
    typeId: id,
    minutesLost: z.coerce.number().int().min(0).max(10000),
    pieces: z.coerce.number().int().min(1).max(10000).default(1),
    materialCost: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
    foundInId: id.optional().nullable(),
    originId: id.optional().nullable(),
    jobRef: z.string().max(40).optional().nullable(),
    note: z.string().max(1000).optional().nullable(),
    photo,
  }),
  "quality.void": z.object({ entryId: id }),
  "timer.start": z.object({ standardId: id, pieces: z.coerce.number().int().min(1).max(1000), jobRef: z.string().max(40).optional().nullable() }),
  "timer.pause": z.object({ runId: id }),
  "timer.resume": z.object({ runId: id }),
  "timer.finish": z.object({ runId: id, minutes: z.coerce.number().int().min(1).max(10000).optional().nullable(), reasonId: id.optional().nullable() }),
  "timer.cancel": z.object({ runId: id }),
  "label.bad": z.object({ code: z.string().min(1).max(120), note: z.string().max(500).optional().nullable() }),
} as const;

export type ActionType = keyof typeof ACTION_SCHEMAS;

const PERMS: Record<ActionType, Permission> = {
  "bin.signal": "kanban.signal",
  "bin.undo": "kanban.signal",
  "bin.restock": "kanban.restock",
  "request.status": "kanban.restock",
  "request.fulfill": "kanban.restock",
  "stock.take": "inventory.take",
  "stock.return": "inventory.take",
  "stock.receive": "inventory.adjust",
  "stock.count": "inventory.adjust",
  "stock.adjust": "inventory.adjust",
  "stock.transfer": "inventory.adjust",
  "machine.report": "maintenance.report",
  "ticket.status": "maintenance.work",
  "andon.raise": "andon.raise",
  "andon.ack": "andon.respond",
  "andon.resolve": "andon.respond",
  "task.claim": "scan",
  "task.done": "scan",
  "sop.ack": "sop.view",
  "sop.feedback": "sop.view",
  "kaizen.submit": "kaizen.submit",
  "quality.log": "quality.log",
  "quality.void": "quality.log",
  "timer.start": "timer.use",
  "timer.pause": "timer.use",
  "timer.resume": "timer.use",
  "timer.finish": "timer.use",
  "timer.cancel": "timer.use",
  "label.bad": "scan",
};

export type ActionResult = { ok: boolean; message: string; data?: Record<string, unknown>; duplicate?: boolean };

export class ActionError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

async function savePhoto(tx: Tx, companyId: string, userId: string, dataUrl: string | null | undefined, recordTable?: string, recordId?: string) {
  if (!dataUrl) return null;
  const m = dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) return null;
  const att = await tx.attachment.create({
    data: { companyId, mime: m[1], data: Buffer.from(m[2], "base64"), createdById: userId, recordTable, recordId },
  });
  return att.id;
}

/** Make sure a record belongs to the user's current facility (ORG-1). */
function sameFacility(user: SessionUser, facilityId: string | null | undefined) {
  if (facilityId && facilityId !== user.facilityId) throw new ActionError("That record belongs to another facility", 403);
}

export async function performAction(
  user: SessionUser,
  type: string,
  rawPayload: unknown,
  opts: { clientId?: string; deviceTime?: string | null; offline?: boolean } = {},
): Promise<ActionResult> {
  if (!(type in ACTION_SCHEMAS)) throw new ActionError(`Unknown action ${type}`);
  const t = type as ActionType;
  if (!user.perms.has(PERMS[t])) throw new ActionError("You don't have permission for that", 403);
  const parsed = ACTION_SCHEMAS[t].safeParse(rawPayload);
  if (!parsed.success) throw new ActionError(`Invalid input: ${parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join(", ")}`);
  const p = parsed.data as Record<string, unknown>;

  if (opts.clientId) {
    const done = await db.processedAction.findUnique({ where: { clientId: opts.clientId } });
    if (done) return { ...(done.result as unknown as ActionResult), duplicate: true };
  }

  const deviceTime = opts.deviceTime ? new Date(opts.deviceTime) : null;
  // An action replayed from the offline queue keeps the time it happened; otherwise the server's clock wins.
  const at = opts.offline && deviceTime && deviceTime.getTime() < Date.now() ? deviceTime : new Date();
  const result = await db.$transaction(
    async (tx) => {
      const r = await run(tx, user, t, p, deviceTime, at);
      if (opts.clientId) {
        await tx.processedAction.create({
          data: { clientId: opts.clientId, userId: user.id, type: t, result: r as unknown as Prisma.InputJsonValue },
        });
      }
      return r;
    },
    { timeout: 20_000 },
  );
  // Fire-and-forget push delivery after commit
  deliverPendingPush().catch((e) => console.error(e));
  return result;
}

/** Bin actions accept a bin id or a scanned code (continuous scanning, offline queue). */
async function resolveBinId(tx: Tx, p: Record<string, unknown>) {
  if (p.binId) return p.binId as string;
  const code = normalizeCode(String(p.code ?? ""));
  const qr = await tx.qrCode.findUnique({ where: { shortId: code } });
  if (!qr || qr.type !== "BIN") throw new ActionError(`${code || "Code"} is not a kanban bin label`);
  if (qr.status === "retired" && qr.replacedById) {
    const fresh = await tx.qrCode.findUnique({ where: { id: qr.replacedById } });
    if (fresh) return fresh.recordId;
  }
  return qr.recordId;
}

/** Show the timer's own messages to the builder instead of a server error. */
async function timer<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof TimerError) throw new ActionError(e.message, 409);
    throw e;
  }
}

async function run(tx: Tx, user: SessionUser, t: ActionType, p: Record<string, unknown>, deviceTime: Date | null, at: Date): Promise<ActionResult> {
  const base = { companyId: user.companyId, facilityId: user.facilityId, userId: user.id, deviceId: user.deviceId ?? null, deviceTime };
  switch (t) {
    case "bin.signal": {
      const bin = await tx.kanbanBin.findUniqueOrThrow({ where: { id: await resolveBinId(tx, p) }, include: { card: { include: { item: true } } } });
      sameFacility(user, bin.card.facilityId);
      const r = await signalBin(tx, bin.id, user.id);
      if (r.kind === "already") {
        const when = r.signaledAt ? r.signaledAt.toLocaleString("en-US", { hour: "numeric", minute: "2-digit", month: "short", day: "numeric" }) : "";
        return { ok: true, message: `Already signaled${r.signaledBy ? ` by ${r.signaledBy}` : ""}${when ? ` (${when})` : ""}. No new request made.`, data: { requestId: r.requestId, already: true } };
      }
      return {
        ok: true,
        message: r.urgent ? `Both bins empty! ${bin.card.item.name} flagged urgent.` : `Refill requested for ${bin.card.item.name}. Use bin ${bin.label === "A" ? "B" : "A"}.`,
        data: { requestId: r.requestId, urgent: r.urgent, undo: { type: "bin.undo", payload: { requestId: r.requestId } } },
      };
    }
    case "bin.undo": {
      const ok = await undoSignal(tx, p.requestId as string, user.id);
      return { ok, message: ok ? "Undone." : "Too late to undo; it is already being handled." };
    }
    case "bin.restock": {
      const bin = await tx.kanbanBin.findUniqueOrThrow({ where: { id: await resolveBinId(tx, p) }, include: { card: { include: { item: true } } } });
      sameFacility(user, bin.card.facilityId);
      const r = await restockBin(tx, bin.id, user.id, user.deviceId);
      if (!r.restocked) return { ok: false, message: r.reason };
      return { ok: true, message: `Restocked ${bin.card.item.name} bin ${bin.label}. On hand: ${r.onHand}.` };
    }
    case "request.status": {
      const req = await tx.replenishmentRequest.findUniqueOrThrow({ where: { id: p.requestId as string } });
      sameFacility(user, req.facilityId);
      await setRequestStatus(tx, req.id, p.status as "PICKING", user.id);
      return { ok: true, message: `Marked ${String(p.status).toLowerCase()}.` };
    }
    case "request.fulfill": {
      const req = await tx.replenishmentRequest.findUniqueOrThrow({ where: { id: p.requestId as string } });
      sameFacility(user, req.facilityId);
      const r = await fulfillRequest(tx, req.id, (p.qty as number) ?? null, user.id);
      return r.restocked ? { ok: true, message: `Restocked. On hand: ${r.onHand}.` } : { ok: false, message: r.reason };
    }
    case "stock.take":
    case "stock.return": {
      const loc = await tx.location.findUniqueOrThrow({ where: { id: p.locationId as string } });
      sameFacility(user, loc.facilityId);
      const item = await tx.item.findUniqueOrThrow({ where: { id: p.itemId as string } });
      const sign = t === "stock.take" ? -1 : 1;
      const r = await postTxn(tx, { ...base, itemId: item.id, locationId: loc.id, qtyDelta: sign * (p.qty as number), type: t === "stock.take" ? "ISSUE" : "RETURN", jobRef: (p.jobRef as string) ?? null });
      return {
        ok: true,
        message: `${t === "stock.take" ? "Took" : "Returned"} ${p.qty} ${item.uom} ${item.name}. On hand: ${r.onHand}.`,
        data: { undo: { type: t === "stock.take" ? "stock.return" : "stock.take", payload: { itemId: item.id, locationId: loc.id, qty: p.qty } } },
      };
    }
    case "stock.receive": {
      const loc = await tx.location.findUniqueOrThrow({ where: { id: p.locationId as string } });
      sameFacility(user, loc.facilityId);
      const r = await postTxn(tx, { ...base, itemId: p.itemId as string, locationId: loc.id, qtyDelta: p.qty as number, type: "RECEIVE", note: (p.note as string) ?? null });
      return { ok: true, message: `Received. On hand: ${r.onHand}.` };
    }
    case "stock.count": {
      const loc = await tx.location.findUniqueOrThrow({ where: { id: p.locationId as string } });
      sameFacility(user, loc.facilityId);
      const current = await onHand(tx, p.itemId as string, loc.id);
      const delta = (p.counted as number) - current;
      if (delta !== 0) await postTxn(tx, { ...base, itemId: p.itemId as string, locationId: loc.id, qtyDelta: delta, type: "COUNT", note: `Counted ${p.counted} (system ${current})` });
      return { ok: true, message: delta === 0 ? `Count matches (${current}).` : `Count saved. Variance ${delta > 0 ? "+" : ""}${delta}.`, data: { variance: delta } };
    }
    case "stock.adjust": {
      const loc = await tx.location.findUniqueOrThrow({ where: { id: p.locationId as string } });
      sameFacility(user, loc.facilityId);
      const r = await postTxn(tx, { ...base, itemId: p.itemId as string, locationId: loc.id, qtyDelta: p.qty as number, type: "ADJUST", note: p.note as string });
      return { ok: true, message: `Adjusted. On hand: ${r.onHand}.` };
    }
    case "stock.transfer": {
      const from = await tx.location.findUniqueOrThrow({ where: { id: p.fromLocationId as string } });
      const to = await tx.location.findUniqueOrThrow({ where: { id: p.toLocationId as string } });
      sameFacility(user, from.facilityId);
      sameFacility(user, to.facilityId); // cross-facility transfers are Phase 4
      const q = p.qty as number;
      await postTxn(tx, { ...base, itemId: p.itemId as string, locationId: from.id, qtyDelta: -q, type: "TRANSFER_OUT", refTable: "Location", refId: to.id });
      await postTxn(tx, { ...base, itemId: p.itemId as string, locationId: to.id, qtyDelta: q, type: "TRANSFER_IN", refTable: "Location", refId: from.id });
      return { ok: true, message: `Moved ${q} from ${from.code} to ${to.code}.` };
    }
    case "machine.report": {
      const m = await tx.machine.findUniqueOrThrow({ where: { id: p.machineId as string } });
      sameFacility(user, m.facilityId);
      const photoId = await savePhoto(tx, user.companyId, user.id, p.photo as string);
      const ticket = await reportIssue(tx, { machineId: m.id, issue: p.issue as string, canRun: p.canRun as "YES", photoId, userId: user.id });
      return { ok: true, message: `Ticket #${ticket.number} sent to maintenance.`, data: { ticketId: ticket.id } };
    }
    case "ticket.status": {
      const tk = await tx.maintenanceTicket.findUniqueOrThrow({ where: { id: p.ticketId as string } });
      sameFacility(user, tk.facilityId);
      await setTicketStatus(tx, tk.id, p.status as "COMPLETED", user.id, {
        assignedToId: p.assignedToId as string | undefined,
        causeCode: p.causeCode as string | undefined,
        fixNotes: p.fixNotes as string | undefined,
        laborMinutes: p.laborMinutes as number | undefined,
      });
      return { ok: true, message: `Ticket #${tk.number} ${String(p.status).replace("_", " ").toLowerCase()}.` };
    }
    case "andon.raise": {
      if (p.machineId) sameFacility(user, (await tx.machine.findUniqueOrThrow({ where: { id: p.machineId as string } })).facilityId);
      if (p.workCenterId) sameFacility(user, (await tx.workCenter.findUniqueOrThrow({ where: { id: p.workCenterId as string } })).facilityId);
      const call = await raiseAndon(tx, {
        companyId: user.companyId,
        facilityId: user.facilityId,
        category: p.category as "HELP",
        userId: user.id,
        machineId: (p.machineId as string) ?? null,
        workCenterId: (p.workCenterId as string) ?? null,
        locationText: (p.locationText as string) ?? null,
        note: (p.note as string) ?? null,
      });
      return { ok: true, message: "Help is on the way. Andon raised.", data: { andonId: call.id } };
    }
    case "andon.ack": {
      const a = await tx.andonCall.findUniqueOrThrow({ where: { id: p.andonId as string } });
      sameFacility(user, a.facilityId);
      await acknowledgeAndon(tx, a.id, user.id);
      return { ok: true, message: "Acknowledged. They can see you're on the way." };
    }
    case "andon.resolve": {
      const a = await tx.andonCall.findUniqueOrThrow({ where: { id: p.andonId as string } });
      sameFacility(user, a.facilityId);
      await resolveAndon(tx, a.id, user.id, (p.cause as string) ?? null);
      return { ok: true, message: "Andon resolved." };
    }
    case "task.claim": {
      const task = await tx.task.findUniqueOrThrow({ where: { id: p.taskId as string } });
      sameFacility(user, task.facilityId);
      const r = await claimTask(tx, task.id, user.id);
      if (r.claimedById && r.claimedById !== user.id) {
        const who = await tx.user.findUnique({ where: { id: r.claimedById } });
        return { ok: false, message: `${who?.name ?? "Someone"} already has it.` };
      }
      if (task.sourceTable === "AndonCall") await acknowledgeAndon(tx, task.sourceId, user.id);
      return { ok: true, message: "It's yours." };
    }
    case "task.done": {
      const task = await tx.task.findUniqueOrThrow({ where: { id: p.taskId as string } });
      sameFacility(user, task.facilityId);
      // TSK-5: completing a task advances its source record
      if (task.sourceTable === "ReplenishmentRequest") {
        if (!user.perms.has("kanban.restock")) throw new ActionError("Only material handlers can restock", 403);
        const r = await fulfillRequest(tx, task.sourceId, null, user.id);
        if (!r.restocked) await closeTasksForSource(tx, task.sourceTable, task.sourceId, user.id);
      } else if (task.sourceTable === "AndonCall") {
        await resolveAndon(tx, task.sourceId, user.id, null);
      } else if (task.sourceTable === "MaintenanceTicket") {
        if (!user.perms.has("maintenance.work")) throw new ActionError("Only maintenance can complete tickets", 403);
        await setTicketStatus(tx, task.sourceId, "COMPLETED", user.id);
      } else {
        await tx.task.update({ where: { id: task.id }, data: { status: "DONE", closedAt: new Date(), events: { create: { action: "done", userId: user.id } } } });
      }
      return { ok: true, message: "Done." };
    }
    case "sop.ack": {
      await tx.sopAck.upsert({
        where: { sopVersionId_userId: { sopVersionId: p.versionId as string, userId: user.id } },
        create: { sopVersionId: p.versionId as string, userId: user.id },
        update: {},
      });
      return { ok: true, message: "Acknowledged. Thanks." };
    }
    case "sop.feedback": {
      await sopFeedback(tx, { sopId: p.sopId as string, companyId: user.companyId, facilityId: user.facilityId, userId: user.id, note: p.note as string });
      return { ok: true, message: "Sent to the SOP owner." };
    }
    case "kaizen.submit": {
      const k = await tx.kaizen.create({
        data: {
          companyId: user.companyId,
          facilityId: user.facilityId,
          problem: p.problem as string,
          wasteType: (p.wasteType as string) ?? null,
          idea: (p.idea as string) ?? null,
          area: (p.area as string) ?? null,
          submittedById: user.id,
        },
      });
      const photoId = await savePhoto(tx, user.companyId, user.id, p.photo as string, "Kaizen", k.id);
      if (photoId) await tx.kaizen.update({ where: { id: k.id }, data: { photoId } });
      await createTask(tx, {
        companyId: user.companyId,
        facilityId: user.facilityId,
        type: "kaizen",
        title: `Kaizen idea: ${(p.problem as string).slice(0, 60)}`,
        detail: (p.idea as string) ?? null,
        sourceTable: "Kaizen",
        sourceId: k.id,
        groupCode: "LEADS",
        channel: "inapp",
        url: `/kaizen#${k.id}`,
        escalation: [{ afterMinutes: 7 * 24 * 60, groupCode: "MANAGERS", when: "open" }],
        actorId: user.id,
      });
      return { ok: true, message: "Thanks! Your idea was sent to the team lead." };
    }
    case "quality.log": {
      const { photo: dataUrl, ...entry } = p as z.infer<(typeof ACTION_SCHEMAS)["quality.log"]>;
      const type = await tx.qualityType.findUnique({ where: { id: entry.typeId } });
      if (!type) throw new ActionError("Pick what went wrong");
      sameFacility(user, type.facilityId);
      const deptIds = [...new Set([entry.foundInId, entry.originId].filter(Boolean) as string[])];
      if ((await tx.department.count({ where: { id: { in: deptIds }, facilityId: user.facilityId } })) !== deptIds.length) throw new ActionError("That area belongs to another facility", 403);
      const e = await tx.qualityEntry.create({ data: { ...entry, companyId: user.companyId, facilityId: user.facilityId, loggedById: user.id, createdAt: at } });
      const photoId = await savePhoto(tx, user.companyId, user.id, dataUrl, "QualityEntry", e.id);
      if (photoId) await tx.qualityEntry.update({ where: { id: e.id }, data: { photoId } });
      return { ok: true, message: `Logged: ${type.name}`, data: { undo: { type: "quality.void", payload: { entryId: e.id } } } };
    }
    case "quality.void": {
      const e = await tx.qualityEntry.findUnique({ where: { id: p.entryId as string } });
      if (!e) throw new ActionError("Entry not found", 404);
      sameFacility(user, e.facilityId);
      if (e.loggedById !== user.id && !user.perms.has("quality.manage")) throw new ActionError("Only a lead can remove someone else's entry", 403);
      await tx.qualityEntry.update({ where: { id: e.id }, data: { voidedAt: new Date() } });
      return { ok: true, message: "Entry removed" };
    }
    case "timer.start": {
      const r = await timer(() => startRun(tx, user, p as z.infer<(typeof ACTION_SCHEMAS)["timer.start"]>, at));
      return { ok: true, message: `Started: ${r.standard.name}` };
    }
    case "timer.pause":
      await timer(() => pauseRun(tx, user, p.runId as string, at));
      return { ok: true, message: "Paused" };
    case "timer.resume":
      await timer(() => resumeRun(tx, user, p.runId as string, at));
      return { ok: true, message: "Back to work" };
    case "timer.finish": {
      const r = await timer(() => finishRun(tx, user, p.runId as string, p.minutes as number | null, at));
      const over = r.targetMinutes ? r.workedMinutes! - r.targetMinutes : 0;
      if (p.reasonId && over > 0) {
        const type = await tx.qualityType.findFirst({ where: { id: p.reasonId as string, facilityId: user.facilityId, kind: "DOWNTIME" } });
        if (!type) throw new ActionError("Pick a reason from the list");
        const std = await tx.workStandard.findUniqueOrThrow({ where: { id: r.standardId } });
        await tx.qualityEntry.create({
          data: { companyId: user.companyId, facilityId: user.facilityId, typeId: type.id, minutesLost: over, jobRef: r.jobRef, note: `From the timer: ${std.name}`, loggedById: user.id, createdAt: at },
        });
      }
      return { ok: true, message: over > 0 || !r.targetMinutes ? "Finished. Nice work!" : "Finished on target!" };
    }
    case "timer.cancel":
      await timer(() => cancelRun(tx, user, p.runId as string, user.perms.has("timer.manage"), at));
      return { ok: true, message: "Timer thrown away" };
    case "label.bad": {
      const code = normalizeCode(p.code as string);
      await createTask(tx, {
        companyId: user.companyId,
        facilityId: user.facilityId,
        type: "bad_label",
        title: `Bad or unknown label: ${code}`,
        detail: (p.note as string) ?? null,
        sourceTable: "QrCode",
        sourceId: code,
        groupCode: "MATERIAL",
        channel: "inapp",
        url: `/labels?code=${encodeURIComponent(code)}`,
        actorId: user.id,
      });
      return { ok: true, message: "Reported. Someone will reprint it." };
    }
  }
}
