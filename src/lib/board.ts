import { db } from "./db";
import { num } from "./numbers";
import { ANDON_LABELS } from "./andon";
import { runningTimers } from "./timer";

/** Data for the shop dashboard and department display boards (VIS-2, Phase 1 subset). */
export async function boardData(facilityId: string, departmentId?: string | null) {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const deptFilter = departmentId ? { departmentId } : {};

  const [andons, machines, requests, overdueTasks, openTasks, restockedToday, signaledToday, ticketsOpen, facility] = await Promise.all([
    db.andonCall.findMany({
      where: { facilityId, status: { not: "RESOLVED" }, ...(departmentId ? { OR: [{ departmentId }, { departmentId: null }] } : {}) },
      orderBy: { raisedAt: "asc" },
    }),
    db.machine.findMany({
      where: { facilityId, archivedAt: null, status: { in: ["DOWN", "RUNNING_WITH_ISSUE", "UNDER_PM"] }, ...deptFilter },
      orderBy: [{ status: "asc" }, { name: "asc" }],
    }),
    db.replenishmentRequest.findMany({
      where: { facilityId, status: { in: ["SIGNALED", "PICKING", "ORDERED", "RECEIVED"] } },
      include: { item: true, kanbanBin: { include: { card: { include: { location: true } } } } },
      orderBy: [{ urgent: "desc" }, { createdAt: "asc" }],
    }),
    db.task.count({ where: { facilityId, status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] }, escalationLevel: { gt: 0 } } }),
    db.task.count({ where: { facilityId, status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } } }),
    db.replenishmentRequest.count({ where: { facilityId, status: "RESTOCKED", closedAt: { gte: startOfDay } } }),
    db.replenishmentRequest.count({ where: { facilityId, createdAt: { gte: startOfDay } } }),
    db.maintenanceTicket.count({ where: { facilityId, status: { in: ["REPORTED", "ASSIGNED", "IN_PROGRESS", "WAITING_PARTS"] } } }),
    db.facility.findUniqueOrThrow({ where: { id: facilityId } }),
  ]);
  // Jobs only: the board and shop TVs never name who is being timed (VIS-4).
  const timers = (await runningTimers(db, facilityId)).map(({ userId: _who, ...t }) => t);
  const userIds = Array.from(new Set(andons.flatMap((a) => [a.raisedById, a.acknowledgedById]).filter(Boolean) as string[]));
  const users = new Map((await db.user.findMany({ where: { id: { in: userIds } } })).map((u) => [u.id, u.name]));
  const locIds = requests.map((r) => r.locationId);
  const locs = new Map((await db.location.findMany({ where: { id: { in: locIds } } })).map((l) => [l.id, l.code]));

  return {
    facility: { id: facility.id, name: facility.name },
    generatedAt: now.toISOString(),
    timers,
    andons: andons.map((a) => ({
      id: a.id,
      category: a.category,
      label: ANDON_LABELS[a.category],
      status: a.status,
      where: a.locationText,
      note: a.note,
      raisedBy: a.raisedById ? users.get(a.raisedById) ?? null : null,
      acknowledgedBy: a.acknowledgedById ? users.get(a.acknowledgedById) ?? null : null,
      ageMinutes: Math.floor((now.getTime() - a.raisedAt.getTime()) / 60000),
      escalationLevel: a.escalationLevel,
    })),
    machines: machines.map((m) => ({ id: m.id, name: m.name, code: m.code, status: m.status })),
    signals: requests.map((r) => ({
      id: r.id,
      item: r.item.name,
      itemCode: r.item.code,
      location: locs.get(r.locationId) ?? "",
      bin: r.kanbanBin?.label ?? null,
      qty: num(r.qty),
      uom: r.item.uom,
      status: r.status,
      urgent: r.urgent,
      source: r.source,
      ageHours: Math.round(((now.getTime() - r.createdAt.getTime()) / 3600000) * 10) / 10,
      overdue: (now.getTime() - r.createdAt.getTime()) / 86400000 > (r.item.leadTimeDays ?? 1),
    })),
    stats: { openTasks, overdueTasks, restockedToday, signaledToday, ticketsOpen },
  };
}

export type BoardData = Awaited<ReturnType<typeof boardData>>;
