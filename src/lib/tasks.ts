import type { Prisma } from "@prisma/client";
import { db, type DbLike } from "./db";

export type EscalationStep = { afterMinutes: number; groupCode: string; when: "unacked" | "open" };

export type NewTask = {
  companyId: string;
  facilityId: string;
  type: string;
  title: string;
  detail?: string | null;
  sourceTable: string;
  sourceId: string;
  groupCode?: string | null;
  assigneeUserId?: string | null;
  priority?: "URGENT" | "HIGH" | "NORMAL" | "LOW";
  /** push = phone/tablet push + inbox; inapp = inbox only (section 11.2) */
  channel?: "push" | "inapp";
  url: string;
  escalation?: EscalationStep[];
  actorId?: string | null;
};

export async function findGroup(tx: DbLike, facilityId: string, code: string) {
  return tx.group.findUnique({ where: { facilityId_code: { facilityId, code } }, include: { members: true } });
}

/** Write in-app (and pending push) notifications for a set of users. */
export async function notifyUsers(
  tx: DbLike,
  args: { companyId: string; userIds: string[]; title: string; body?: string | null; url: string; taskId?: string; push: boolean; urgent?: boolean },
) {
  const ids = Array.from(new Set(args.userIds.filter(Boolean)));
  if (!ids.length) return;
  await tx.notification.createMany({
    data: ids.map((userId) => ({
      companyId: args.companyId,
      userId,
      taskId: args.taskId,
      title: args.title,
      body: args.body ?? null,
      url: args.url,
      channel: args.push ? "push" : "inapp",
      urgent: !!args.urgent,
      pushPending: args.push,
    })),
  });
}

export async function groupUserIds(tx: DbLike, facilityId: string, code: string) {
  const g = await findGroup(tx, facilityId, code);
  return g ? g.members.map((m) => m.userId) : [];
}

/** Every report becomes a task with an owner (principle 1.3, TSK-1, TSK-2). */
export async function createTask(tx: DbLike, t: NewTask) {
  const group = t.groupCode ? await findGroup(tx, t.facilityId, t.groupCode) : null;
  const first = t.escalation?.[0];
  const task = await tx.task.create({
    data: {
      companyId: t.companyId,
      facilityId: t.facilityId,
      type: t.type,
      title: t.title,
      detail: t.detail ?? null,
      sourceTable: t.sourceTable,
      sourceId: t.sourceId,
      assigneeGroupId: group?.id ?? null,
      assigneeUserId: t.assigneeUserId ?? null,
      priority: t.priority ?? "NORMAL",
      dueAt: first ? new Date(Date.now() + first.afterMinutes * 60_000) : null,
      escalation: (t.escalation ?? []) as unknown as Prisma.InputJsonValue,
      events: { create: { action: "created", userId: t.actorId ?? null } },
    },
  });
  const recipients = [...(group?.members.map((m) => m.userId) ?? []), ...(t.assigneeUserId ? [t.assigneeUserId] : [])].filter(
    (id) => id !== t.actorId,
  );
  await notifyUsers(tx, {
    companyId: t.companyId,
    userIds: recipients,
    title: t.title,
    body: t.detail,
    url: t.url,
    taskId: task.id,
    push: t.channel === "push",
    urgent: t.priority === "URGENT",
  });
  return task;
}

/** Group tasks are claimed by the first person to tap "I've got it" (TSK-4). */
export async function claimTask(tx: DbLike, taskId: string, userId: string) {
  const task = await tx.task.findUniqueOrThrow({ where: { id: taskId } });
  if (task.status === "DONE" || task.status === "CANCELLED") return task;
  if (task.claimedById && task.claimedById !== userId) return task;
  const updated = await tx.task.update({
    where: { id: taskId },
    data: { claimedById: userId, status: "ACKNOWLEDGED", events: { create: { action: "claimed", userId } } },
  });
  return updated;
}

/** Close all open tasks for a source record (TSK-5: closing the source closes its tasks). */
export async function closeTasksForSource(tx: DbLike, sourceTable: string, sourceId: string, userId: string | null, status: "DONE" | "CANCELLED" = "DONE") {
  const open = await tx.task.findMany({ where: { sourceTable, sourceId, status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } } });
  for (const t of open) {
    await tx.task.update({
      where: { id: t.id },
      data: { status, closedAt: new Date(), events: { create: { action: status.toLowerCase(), userId } } },
    });
  }
  return open.length;
}

export async function acknowledgeTasksForSource(tx: DbLike, sourceTable: string, sourceId: string, userId: string) {
  const open = await tx.task.findMany({ where: { sourceTable, sourceId, status: "OPEN" } });
  for (const t of open) {
    await tx.task.update({
      where: { id: t.id },
      data: { status: "ACKNOWLEDGED", claimedById: t.claimedById ?? userId, events: { create: { action: "acknowledged", userId } } },
    });
  }
}

/**
 * Escalation runner (TSK-3, AND-5). Idempotent; safe to call often.
 * Runs from the cron endpoint and, throttled, from display/dashboard polling.
 */
export async function runEscalations(now = new Date()) {
  const candidates = await db.task.findMany({
    where: { status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] }, dueAt: { lte: now } },
    take: 500,
  });
  let escalated = 0;
  for (const t of candidates) {
    const plan = (Array.isArray(t.escalation) ? t.escalation : []) as unknown as EscalationStep[];
    let level = t.escalationLevel;
    let changed = false;
    // Walk forward through every step whose time has passed
    while (level < plan.length) {
      const step = plan[level];
      const at = t.createdAt.getTime() + step.afterMinutes * 60_000;
      if (at > now.getTime()) break;
      const applies = step.when === "open" || t.status === "OPEN";
      if (applies) {
        await db.$transaction(async (tx) => {
          const userIds = await groupUserIds(tx, t.facilityId, step.groupCode);
          await notifyUsers(tx, {
            companyId: t.companyId,
            userIds,
            title: `Escalated: ${t.title}`,
            body: step.when === "unacked" ? `Not acknowledged after ${step.afterMinutes} min` : `Still open after ${step.afterMinutes} min`,
            url: `/tasks/${t.id}`,
            taskId: t.id,
            push: true,
            urgent: true,
          });
          await tx.taskEvent.create({ data: { taskId: t.id, action: `escalated:${step.groupCode}` } });
        });
        escalated++;
      }
      level++;
      changed = true;
    }
    if (changed) {
      const next = plan[level];
      await db.task.update({
        where: { id: t.id },
        data: {
          escalationLevel: level,
          lastEscalatedAt: now,
          dueAt: next ? new Date(t.createdAt.getTime() + next.afterMinutes * 60_000) : null,
        },
      });
      if (t.sourceTable === "AndonCall") {
        await db.andonCall.update({ where: { id: t.sourceId }, data: { escalationLevel: level } }).catch(() => {});
      }
    }
  }
  return escalated;
}

let lastRun = 0;
/** Throttled escalation run for polling endpoints (at most every 20 s per server instance). */
export async function maybeRunEscalations() {
  if (Date.now() - lastRun < 20_000) return;
  lastRun = Date.now();
  try {
    await runEscalations();
    const { deliverPendingPush } = await import("./push");
    await deliverPendingPush();
  } catch (err) {
    console.error("escalation run failed", err);
  }
}
