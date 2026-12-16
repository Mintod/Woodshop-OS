import type { AndonCategory } from "@prisma/client";
import type { DbLike } from "./db";
import { closeTasksForSource, acknowledgeTasksForSource, createTask } from "./tasks";
import { facilitySettings } from "./settings";

export const ANDON_LABELS: Record<AndonCategory, string> = {
  MATERIAL: "Out of material",
  MACHINE: "Machine issue",
  QUALITY: "Quality question",
  HELP: "Need help / info",
  SAFETY: "Safety",
};

/** AND-1..5: raise in 2 taps; responder group notified; escalates if not acknowledged / resolved. */
export async function raiseAndon(
  tx: DbLike,
  a: {
    companyId: string;
    facilityId: string;
    category: AndonCategory;
    userId: string | null;
    workCenterId?: string | null;
    machineId?: string | null;
    departmentId?: string | null;
    locationText?: string | null;
    note?: string | null;
  },
) {
  const facility = await tx.facility.findUniqueOrThrow({ where: { id: a.facilityId } });
  const s = facilitySettings(facility.settings);
  let departmentId = a.departmentId ?? null;
  let where = a.locationText ?? "";
  if (a.machineId) {
    const m = await tx.machine.findUnique({ where: { id: a.machineId } });
    if (m) {
      departmentId = departmentId ?? m.departmentId;
      where = where || m.name;
    }
  }
  if (a.workCenterId) {
    const wc = await tx.workCenter.findUnique({ where: { id: a.workCenterId } });
    if (wc) {
      departmentId = departmentId ?? wc.departmentId;
      where = where || wc.name;
    }
  }
  const call = await tx.andonCall.create({
    data: {
      companyId: a.companyId,
      facilityId: a.facilityId,
      category: a.category,
      workCenterId: a.workCenterId ?? null,
      machineId: a.machineId ?? null,
      departmentId,
      locationText: where || null,
      note: a.note ?? null,
      raisedById: a.userId,
    },
  });
  await createTask(tx, {
    companyId: a.companyId,
    facilityId: a.facilityId,
    type: "andon",
    title: `ANDON · ${ANDON_LABELS[a.category]}${where ? ` · ${where}` : ""}`,
    detail: a.note ?? null,
    sourceTable: "AndonCall",
    sourceId: call.id,
    groupCode: s.andonGroups[a.category],
    priority: "URGENT",
    channel: "push",
    url: `/andon#${call.id}`,
    escalation: [
      { afterMinutes: s.andonAckMinutes, groupCode: s.leadGroup, when: "unacked" },
      { afterMinutes: s.andonResolveMinutes, groupCode: s.managerGroup, when: "open" },
    ],
    actorId: a.userId,
  });
  return call;
}

export async function acknowledgeAndon(tx: DbLike, id: string, userId: string) {
  const call = await tx.andonCall.findUniqueOrThrow({ where: { id } });
  if (call.status !== "RAISED") return call;
  const updated = await tx.andonCall.update({
    where: { id },
    data: { status: "ACKNOWLEDGED", acknowledgedById: userId, acknowledgedAt: new Date() },
  });
  await acknowledgeTasksForSource(tx, "AndonCall", id, userId);
  return updated;
}

export async function resolveAndon(tx: DbLike, id: string, userId: string, cause?: string | null) {
  const call = await tx.andonCall.findUniqueOrThrow({ where: { id } });
  if (call.status === "RESOLVED") return call;
  const updated = await tx.andonCall.update({
    where: { id },
    data: {
      status: "RESOLVED",
      resolvedById: userId,
      resolvedAt: new Date(),
      cause: cause ?? null,
      acknowledgedById: call.acknowledgedById ?? userId,
      acknowledgedAt: call.acknowledgedAt ?? new Date(),
    },
  });
  await closeTasksForSource(tx, "AndonCall", id, userId);
  return updated;
}

/** AND-6: one-tap causes when resolving. */
export const ANDON_CAUSES = [
  "Material not stocked",
  "Machine fault",
  "Setup / tooling",
  "Unclear instructions",
  "Quality issue resolved",
  "Waiting on another dept",
  "Other",
];
