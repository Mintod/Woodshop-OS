import { Prisma } from "@prisma/client";
import type { DbLike } from "./db";
import { num } from "./numbers";
import { postTxn } from "./inventory";
import { closeTasksForSource, createTask, groupUserIds, notifyUsers } from "./tasks";
import { facilitySettings } from "./settings";

const OPEN = ["SIGNALED", "PICKING", "ORDERED", "RECEIVED"] as const;

async function loadBin(tx: DbLike, binId: string) {
  return tx.kanbanBin.findUniqueOrThrow({
    where: { id: binId },
    include: { card: { include: { item: true, location: true, bins: true } } },
  });
}

export type SignalResult =
  | { kind: "signaled"; requestId: string; urgent: boolean }
  | { kind: "already"; requestId: string | null; signaledBy: string | null; signaledAt: Date | null };

/**
 * KAN-2: one tap on an empty bin creates a replenishment request; no form.
 * KAN-4: both bins signaled → urgent. KAN-5: re-scanning a signaled bin never duplicates.
 */
export async function signalBin(tx: DbLike, binId: string, userId: string | null): Promise<SignalResult> {
  const bin = await loadBin(tx, binId);
  const card = bin.card;
  if (bin.status === "SIGNALED") {
    const req = await tx.replenishmentRequest.findFirst({
      where: { kanbanBinId: bin.id, status: { in: [...OPEN] } },
      orderBy: { createdAt: "desc" },
    });
    let who: string | null = null;
    if (req?.requestedById) who = (await tx.user.findUnique({ where: { id: req.requestedById } }))?.name ?? null;
    return { kind: "already", requestId: req?.id ?? null, signaledBy: who, signaledAt: req?.createdAt ?? null };
  }
  await tx.kanbanBin.update({ where: { id: bin.id }, data: { status: "SIGNALED" } });
  const otherSignaled = card.bins.some((b) => b.id !== bin.id && b.status === "SIGNALED");
  const req = await tx.replenishmentRequest.create({
    data: {
      companyId: card.companyId,
      facilityId: card.facilityId,
      itemId: card.itemId,
      locationId: card.locationId,
      kanbanBinId: bin.id,
      qty: card.binQty,
      source: "kanban",
      urgent: otherSignaled,
      requestedById: userId,
    },
  });
  const facility = await tx.facility.findUniqueOrThrow({ where: { id: card.facilityId } });
  const s = facilitySettings(facility.settings);
  const handlerGroup = card.handlerGroupId
    ? (await tx.group.findUnique({ where: { id: card.handlerGroupId } }))?.code ?? s.kanbanGroup
    : s.kanbanGroup;
  const label = `${card.item.name} (${card.location.code}, bin ${bin.label})`;
  if (otherSignaled) {
    await tx.replenishmentRequest.updateMany({
      where: { kanbanBin: { kanbanCardId: card.id }, status: { in: [...OPEN] } },
      data: { urgent: true },
    });
    const task = await createTask(tx, {
      companyId: card.companyId,
      facilityId: card.facilityId,
      type: "kanban",
      title: `BOTH BINS EMPTY: ${card.item.name}`,
      detail: `${card.location.code}. Restock ${num(card.binQty)} ${card.item.uom} now.`,
      sourceTable: "ReplenishmentRequest",
      sourceId: req.id,
      groupCode: handlerGroup,
      priority: "URGENT",
      channel: "push",
      url: `/kanban?request=${req.id}`,
      escalation: [{ afterMinutes: s.bothBinsEmptyHours * 60, groupCode: s.managerGroup, when: "open" }],
      actorId: userId,
    });
    // KAN-4: both bins empty also notifies the team leads right away
    await notifyUsers(tx, {
      companyId: card.companyId,
      userIds: (await groupUserIds(tx, card.facilityId, s.leadGroup)).filter((id) => id !== userId),
      title: `BOTH BINS EMPTY: ${card.item.name}`,
      body: `${card.location.code}. Production may stop.`,
      url: `/kanban?request=${req.id}`,
      taskId: task.id,
      push: true,
      urgent: true,
    });
  } else {
    const leadDays = card.item.leadTimeDays ?? 1;
    await createTask(tx, {
      companyId: card.companyId,
      facilityId: card.facilityId,
      type: "kanban",
      title: `Bin empty: ${label}`,
      detail: `Refill ${num(card.binQty)} ${card.item.uom}. Source: ${card.source.toLowerCase().replace("_", " ")}.`,
      sourceTable: "ReplenishmentRequest",
      sourceId: req.id,
      groupCode: handlerGroup,
      priority: "NORMAL",
      channel: "inapp",
      url: `/kanban?request=${req.id}`,
      escalation: [{ afterMinutes: leadDays * 24 * 60, groupCode: s.leadGroup, when: "open" }],
      actorId: userId,
    });
  }
  return { kind: "signaled", requestId: req.id, urgent: otherSignaled };
}

/** UI-6 undo within a short window: cancel the request and put the bin back in use. */
export async function undoSignal(tx: DbLike, requestId: string, userId: string | null) {
  const req = await tx.replenishmentRequest.findUniqueOrThrow({ where: { id: requestId } });
  if (req.status !== "SIGNALED" || !req.kanbanBinId) return false;
  if (Date.now() - req.createdAt.getTime() > 5 * 60_000) return false;
  await tx.replenishmentRequest.update({ where: { id: req.id }, data: { status: "CANCELLED", closedAt: new Date() } });
  await tx.kanbanBin.update({ where: { id: req.kanbanBinId }, data: { status: "IN_USE" } });
  await closeTasksForSource(tx, "ReplenishmentRequest", req.id, userId, "CANCELLED");
  return true;
}

/** KAN-3: scan bin → Restocked adds the bin quantity to on-hand and closes the signal. */
export async function restockBin(tx: DbLike, binId: string, userId: string | null, deviceId?: string | null) {
  const bin = await loadBin(tx, binId);
  const card = bin.card;
  const req = await tx.replenishmentRequest.findFirst({
    where: { kanbanBinId: bin.id, status: { in: [...OPEN] } },
    orderBy: { createdAt: "asc" },
  });
  if (bin.status !== "SIGNALED" && !req) return { restocked: false as const, reason: "Bin is already in use" };
  const { onHand } = await postTxn(tx, {
    companyId: card.companyId,
    facilityId: card.facilityId,
    itemId: card.itemId,
    locationId: card.locationId,
    qtyDelta: num(card.binQty),
    type: "RESTOCK",
    userId,
    deviceId,
    refTable: "KanbanBin",
    refId: bin.id,
  });
  await tx.kanbanBin.update({ where: { id: bin.id }, data: { status: "IN_USE" } });
  if (req) {
    await tx.replenishmentRequest.update({ where: { id: req.id }, data: { status: "RESTOCKED", closedAt: new Date() } });
    await closeTasksForSource(tx, "ReplenishmentRequest", req.id, userId);
  }
  return { restocked: true as const, onHand };
}

/** Move a request along Signaled → Picking/Ordered → Received (KAN-3). */
export async function setRequestStatus(tx: DbLike, requestId: string, status: "PICKING" | "ORDERED" | "RECEIVED" | "CANCELLED", userId: string | null) {
  const req = await tx.replenishmentRequest.update({
    where: { id: requestId },
    data: { status, closedAt: status === "CANCELLED" ? new Date() : null },
  });
  if (status === "CANCELLED") {
    if (req.kanbanBinId) await tx.kanbanBin.update({ where: { id: req.kanbanBinId }, data: { status: "IN_USE" } });
    await closeTasksForSource(tx, "ReplenishmentRequest", req.id, userId, "CANCELLED");
  } else {
    const tasks = await tx.task.findMany({ where: { sourceTable: "ReplenishmentRequest", sourceId: req.id, status: "OPEN" } });
    for (const t of tasks)
      await tx.task.update({ where: { id: t.id }, data: { status: "IN_PROGRESS", claimedById: t.claimedById ?? userId } });
  }
  return req;
}

/** Restock a min/max request (no bins): receive qty into its location and close it. */
export async function fulfillRequest(tx: DbLike, requestId: string, qty: number | null, userId: string | null) {
  const req = await tx.replenishmentRequest.findUniqueOrThrow({ where: { id: requestId } });
  if (req.kanbanBinId) return restockBin(tx, req.kanbanBinId, userId);
  const { onHand } = await postTxn(tx, {
    companyId: req.companyId,
    facilityId: req.facilityId,
    itemId: req.itemId,
    locationId: req.locationId,
    qtyDelta: qty ?? num(req.qty),
    type: "RESTOCK",
    userId,
    refTable: "ReplenishmentRequest",
    refId: req.id,
  });
  await tx.replenishmentRequest.update({ where: { id: req.id }, data: { status: "RESTOCKED", closedAt: new Date() } });
  await closeTasksForSource(tx, "ReplenishmentRequest", req.id, userId);
  return { restocked: true as const, onHand };
}

/** KAN-8 sizing helper: bin qty = avg daily usage × lead time × safety factor. */
export async function suggestBinQty(tx: DbLike, itemId: string, locationId: string, leadTimeDays: number, safety = 1.5) {
  const since = new Date(Date.now() - 90 * 86400_000);
  const agg = await tx.inventoryTransaction.aggregate({
    where: { itemId, locationId, createdAt: { gte: since }, type: "ISSUE" },
    _sum: { qtyDelta: true },
  });
  const used = -num(agg._sum.qtyDelta);
  const daily = used / 90;
  return { dailyUsage: daily, suggested: Math.ceil(daily * Math.max(leadTimeDays, 1) * safety) };
}

export { Prisma };
