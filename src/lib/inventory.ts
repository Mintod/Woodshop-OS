import { Prisma, type TxnType } from "@prisma/client";
import type { DbLike } from "./db";
import { num } from "./numbers";
import { createTask } from "./tasks";
import { facilitySettings } from "./settings";

export type PostTxn = {
  companyId: string;
  facilityId: string;
  itemId: string;
  locationId: string;
  qtyDelta: number;
  type: TxnType;
  userId?: string | null;
  deviceId?: string | null;
  deviceTime?: Date | null;
  jobRef?: string | null;
  refTable?: string | null;
  refId?: string | null;
  note?: string | null;
};

/**
 * The only way stock changes (DAT-1): append to the ledger, then apply the delta to the
 * cached balance. Deltas (never overwrites) make offline sync conflict-free (QR-13).
 */
export async function postTxn(tx: DbLike, t: PostTxn) {
  const item = await tx.item.findUniqueOrThrow({ where: { id: t.itemId } });
  const txn = await tx.inventoryTransaction.create({
    data: {
      companyId: t.companyId,
      facilityId: t.facilityId,
      itemId: t.itemId,
      locationId: t.locationId,
      qtyDelta: new Prisma.Decimal(t.qtyDelta),
      type: t.type,
      unitCost: item.unitCost,
      userId: t.userId ?? null,
      deviceId: t.deviceId ?? null,
      deviceTime: t.deviceTime ?? null,
      jobRef: t.jobRef ?? null,
      refTable: t.refTable ?? null,
      refId: t.refId ?? null,
      note: t.note ?? null,
    },
  });
  const balance = await tx.stockBalance.upsert({
    where: { itemId_locationId: { itemId: t.itemId, locationId: t.locationId } },
    create: {
      companyId: t.companyId,
      facilityId: t.facilityId,
      itemId: t.itemId,
      locationId: t.locationId,
      onHand: new Prisma.Decimal(t.qtyDelta),
    },
    update: { onHand: { increment: new Prisma.Decimal(t.qtyDelta) } },
  });
  if (t.qtyDelta < 0) await checkMinMax(tx, t.companyId, t.facilityId, t.itemId, t.locationId, num(balance.onHand), t.userId ?? null);
  return { txn, onHand: num(balance.onHand) };
}

export async function onHand(tx: DbLike, itemId: string, locationId: string) {
  const b = await tx.stockBalance.findUnique({ where: { itemId_locationId: { itemId, locationId } } });
  return num(b?.onHand);
}

/** Rebuild one balance from the ledger (used by tests and as a repair tool). */
export async function ledgerOnHand(tx: DbLike, itemId: string, locationId: string) {
  const agg = await tx.inventoryTransaction.aggregate({ where: { itemId, locationId }, _sum: { qtyDelta: true } });
  return num(agg._sum.qtyDelta);
}

/** STK-1: at or below min → one open replenishment request for (max - on-hand). */
export async function checkMinMax(tx: DbLike, companyId: string, facilityId: string, itemId: string, locationId: string, current: number, userId: string | null) {
  const il = await tx.itemLocation.findUnique({ where: { itemId_locationId: { itemId, locationId } }, include: { item: true, location: true } });
  if (!il || il.minQty === null || il.item.stockingType === "KANBAN") return null;
  const facility = await tx.facility.findUniqueOrThrow({ where: { id: facilityId } });
  if (!facilitySettings(facility.settings).minMaxEnabled) return null;
  if (current > num(il.minQty)) return null;
  const open = await tx.replenishmentRequest.findFirst({
    where: { itemId, locationId, status: { in: ["SIGNALED", "PICKING", "ORDERED", "RECEIVED"] } },
  });
  if (open) return open;
  const target = il.maxQty !== null ? num(il.maxQty) : num(il.reorderQty) || num(il.minQty) * 2;
  const qty = Math.max(num(il.reorderQty) || 0, target - current, 1);
  const req = await tx.replenishmentRequest.create({
    data: { companyId, facilityId, itemId, locationId, qty: new Prisma.Decimal(qty), source: "minmax", requestedById: userId },
  });
  const s = facilitySettings(facility.settings);
  await createTask(tx, {
    companyId,
    facilityId,
    type: "minmax",
    title: `Below min: ${il.item.name} at ${il.location.code}`,
    detail: `On hand ${current}, min ${num(il.minQty)}. Reorder ${qty} ${il.item.uom}.`,
    sourceTable: "ReplenishmentRequest",
    sourceId: req.id,
    groupCode: s.kanbanGroup,
    channel: "inapp",
    url: `/kanban?request=${req.id}`,
    actorId: userId,
  });
  return req;
}
