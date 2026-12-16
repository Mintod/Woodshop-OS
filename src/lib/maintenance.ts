import type { MachineStatus, TicketStatus } from "@prisma/client";
import type { DbLike } from "./db";
import { nextNumber } from "./numbers";
import { acknowledgeTasksForSource, closeTasksForSource, createTask, groupUserIds, notifyUsers } from "./tasks";
import { facilitySettings } from "./settings";

export type CanRun = "YES" | "CARE" | "NO";

/** MNT-2: priority from machine criticality × can-it-run. */
export function ticketPriority(criticality: string, canRun: CanRun): "URGENT" | "HIGH" | "NORMAL" | "LOW" {
  if (canRun === "NO") return criticality === "A" ? "URGENT" : "HIGH";
  if (canRun === "CARE") return criticality === "A" ? "HIGH" : "NORMAL";
  return criticality === "C" ? "LOW" : "NORMAL";
}

const OPEN_TICKET: TicketStatus[] = ["REPORTED", "ASSIGNED", "IN_PROGRESS", "WAITING_PARTS"];

/** MNT-1..6: three-question report from a machine scan becomes a ticket + task. */
export async function reportIssue(
  tx: DbLike,
  a: { machineId: string; issue: string; canRun: CanRun; photoId?: string | null; userId: string | null },
) {
  const machine = await tx.machine.findUniqueOrThrow({ where: { id: a.machineId } });
  const facility = await tx.facility.findUniqueOrThrow({ where: { id: machine.facilityId } });
  const s = facilitySettings(facility.settings);
  const priority = ticketPriority(machine.criticality, a.canRun);
  const number = await nextNumber(tx, `ticket:${machine.facilityId}`);
  const since = new Date(Date.now() - 90 * 86400_000);
  const priorSame = await tx.maintenanceTicket.count({
    where: { machineId: machine.id, issue: { equals: a.issue, mode: "insensitive" }, createdAt: { gte: since } },
  });
  const ticket = await tx.maintenanceTicket.create({
    data: {
      companyId: machine.companyId,
      facilityId: machine.facilityId,
      number,
      machineId: machine.id,
      reportedById: a.userId,
      issue: a.issue,
      canRun: a.canRun,
      priority,
      photoId: a.photoId ?? null,
      assignedToId: machine.responsibleUserId,
      downtimeStart: a.canRun === "NO" ? new Date() : null,
      repeatFlag: priorSame >= 2, // MNT-6: third report of the same issue in 90 days
    },
  });
  if (a.photoId) await tx.attachment.update({ where: { id: a.photoId }, data: { recordTable: "MaintenanceTicket", recordId: ticket.id } });
  const nextStatus: MachineStatus | null =
    a.canRun === "NO" ? "DOWN" : machine.status === "RUNNING" ? "RUNNING_WITH_ISSUE" : null;
  if (nextStatus) await tx.machine.update({ where: { id: machine.id }, data: { status: nextStatus } });
  const down = a.canRun === "NO";
  const task = await createTask(tx, {
    companyId: machine.companyId,
    facilityId: machine.facilityId,
    type: "maintenance",
    title: `${down ? "MACHINE DOWN" : "Machine issue"}: ${machine.name}`,
    detail: `#${number} ${a.issue}${a.canRun === "CARE" ? " (running with care)" : ""}${ticket.repeatFlag ? " · REPEAT PROBLEM" : ""}`,
    sourceTable: "MaintenanceTicket",
    sourceId: ticket.id,
    assigneeUserId: machine.responsibleUserId,
    groupCode: machine.responsibleUserId ? null : s.maintenanceGroup,
    priority,
    channel: "push",
    url: `/maintenance/${ticket.id}`,
    escalation: down
      ? [{ afterMinutes: s.machineDownAckMinutes, groupCode: s.managerGroup, when: "unacked" }]
      : [{ afterMinutes: s.machineIssueAckHours * 60, groupCode: s.leadGroup, when: "unacked" }],
    actorId: a.userId,
  });
  if (priority === "URGENT") {
    await notifyUsers(tx, {
      companyId: machine.companyId,
      userIds: (await groupUserIds(tx, machine.facilityId, s.managerGroup)).filter((u) => u !== a.userId),
      title: `MACHINE DOWN: ${machine.name}`,
      body: a.issue,
      url: `/maintenance/${ticket.id}`,
      taskId: task.id,
      push: true,
      urgent: true,
    });
  }
  return ticket;
}

/** Machine status follows its open tickets (MCH-2, MNT-4). */
export async function recomputeMachineStatus(tx: DbLike, machineId: string) {
  const machine = await tx.machine.findUniqueOrThrow({ where: { id: machineId } });
  if (machine.status === "RETIRED" || machine.status === "UNDER_PM") return machine.status;
  const open = await tx.maintenanceTicket.findMany({ where: { machineId, status: { in: OPEN_TICKET } } });
  const status: MachineStatus = open.some((t) => t.canRun === "NO")
    ? "DOWN"
    : open.length
      ? "RUNNING_WITH_ISSUE"
      : "RUNNING";
  if (status !== machine.status) await tx.machine.update({ where: { id: machineId }, data: { status } });
  return status;
}

/** MNT-3 workflow. Reporter is notified at each change. */
export async function setTicketStatus(
  tx: DbLike,
  ticketId: string,
  status: TicketStatus,
  userId: string | null,
  extra: { assignedToId?: string | null; causeCode?: string | null; fixNotes?: string | null; laborMinutes?: number | null } = {},
) {
  const before = await tx.maintenanceTicket.findUniqueOrThrow({ where: { id: ticketId }, include: { machine: true } });
  const done = status === "COMPLETED" || status === "VERIFIED" || status === "CANCELLED";
  const ticket = await tx.maintenanceTicket.update({
    where: { id: ticketId },
    data: {
      status,
      assignedToId: extra.assignedToId !== undefined ? extra.assignedToId : status === "IN_PROGRESS" && !before.assignedToId ? userId : undefined,
      causeCode: extra.causeCode ?? undefined,
      fixNotes: extra.fixNotes ?? undefined,
      laborMinutes: extra.laborMinutes ?? undefined,
      completedAt: done && !before.completedAt ? new Date() : undefined,
      downtimeEnd: done && before.downtimeStart && !before.downtimeEnd ? new Date() : undefined,
    },
  });
  if (status === "ASSIGNED" || status === "IN_PROGRESS" || status === "WAITING_PARTS") {
    if (userId) await acknowledgeTasksForSource(tx, "MaintenanceTicket", ticketId, userId);
  }
  if (done) await closeTasksForSource(tx, "MaintenanceTicket", ticketId, userId, status === "CANCELLED" ? "CANCELLED" : "DONE");
  await recomputeMachineStatus(tx, before.machineId);
  if (before.reportedById && before.reportedById !== userId) {
    await notifyUsers(tx, {
      companyId: before.companyId,
      userIds: [before.reportedById],
      title: `${before.machine.name} #${before.number}: ${status.replace("_", " ").toLowerCase()}`,
      body: before.issue,
      url: `/maintenance/${ticketId}`,
      push: false,
    });
  }
  return ticket;
}
