import type { DbLike } from "./db";
import { createTask } from "./tasks";

export type StepInput = { text: string; keyPoint?: string | null; safety?: string | null; photoId?: string | null; settings?: [string, string][] | null; videoUrl?: string | null };

/** Include for an SOP someone linked to a record, to go with `liveSop`. */
export const PUBLISHED = { versions: { where: { status: "PUBLISHED" as const }, select: { id: true } } };

/** The linked SOP, only when the floor can open it: active and published. */
export function liveSop<T extends { archivedAt: Date | null; versions: unknown[] }>(sop: T | null | undefined): T | null {
  return sop && !sop.archivedAt && sop.versions.length ? sop : null;
}

/** An SOP id from a form, or null when it's blank or belongs to another company or facility. */
export async function linkableSop(tx: DbLike, who: { companyId: string; facilityId: string }, sopId: string | null) {
  if (!sopId) return null;
  const sop = await tx.sop.findFirst({ where: { id: sopId, companyId: who.companyId, OR: [{ facilityId: who.facilityId }, { facilityId: null }] }, select: { id: true } });
  return sop?.id ?? null;
}

/** Latest published version (SOP-4: only one published at a time). */
export async function publishedVersion(tx: DbLike, sopId: string) {
  return tx.sopVersion.findFirst({
    where: { sopId, status: "PUBLISHED" },
    include: { steps: { orderBy: { sequence: "asc" } } },
  });
}

/** Get or create the editable draft, copying steps from the published version. */
export async function ensureDraft(tx: DbLike, sopId: string, userId: string | null) {
  const draft = await tx.sopVersion.findFirst({ where: { sopId, status: { in: ["DRAFT", "IN_REVIEW"] } }, include: { steps: { orderBy: { sequence: "asc" } } } });
  if (draft) return draft;
  const latest = await tx.sopVersion.findFirst({ where: { sopId }, orderBy: { version: "desc" }, include: { steps: true } });
  return tx.sopVersion.create({
    data: {
      sopId,
      version: (latest?.version ?? 0) + 1,
      requiresAck: latest?.requiresAck ?? false,
      createdById: userId,
      steps: {
        create: (latest?.steps ?? []).map((s) => ({
          sequence: s.sequence,
          text: s.text,
          keyPoint: s.keyPoint,
          safety: s.safety,
          photoId: s.photoId,
          settings: s.settings ?? undefined,
          videoUrl: s.videoUrl,
        })),
      },
    },
    include: { steps: { orderBy: { sequence: "asc" } } },
  });
}

export async function saveDraftSteps(tx: DbLike, versionId: string, steps: StepInput[]) {
  const v = await tx.sopVersion.findUniqueOrThrow({ where: { id: versionId } });
  if (v.status === "PUBLISHED" || v.status === "SUPERSEDED") throw new Error("Published versions are read-only");
  await tx.sopStep.deleteMany({ where: { sopVersionId: versionId } });
  if (steps.length) {
    await tx.sopStep.createMany({
      data: steps.map((s, i) => ({
        sopVersionId: versionId,
        sequence: i + 1,
        text: s.text,
        keyPoint: s.keyPoint || null,
        safety: s.safety || null,
        photoId: s.photoId || null,
        settings: s.settings && s.settings.length ? s.settings : undefined,
        videoUrl: s.videoUrl || null,
      })),
    });
  }
}

/** SOP-4: publishing supersedes the previous published version. */
export async function publishVersion(tx: DbLike, versionId: string, userId: string | null) {
  const v = await tx.sopVersion.findUniqueOrThrow({ where: { id: versionId } });
  await tx.sopVersion.updateMany({ where: { sopId: v.sopId, status: "PUBLISHED" }, data: { status: "SUPERSEDED" } });
  return tx.sopVersion.update({
    where: { id: versionId },
    data: { status: "PUBLISHED", publishedAt: new Date(), publishedById: userId },
  });
}

/**
 * SOP-5: published versions that require acknowledgment, linked to a machine the user is
 * qualified on, that the user has not yet acknowledged. Shown on next sign-in.
 */
export async function pendingAcks(tx: DbLike, userId: string, facilityId: string) {
  const quals = await tx.machineQualification.findMany({ where: { userId, machine: { facilityId } } });
  if (!quals.length) return [];
  return tx.sopVersion.findMany({
    where: {
      status: "PUBLISHED",
      requiresAck: true,
      acks: { none: { userId } },
      sop: { archivedAt: null, machines: { some: { machineId: { in: quals.map((q) => q.machineId) } } } },
    },
    include: { sop: true },
  });
}

/** SOP-6: "This SOP is wrong or missing a step" → task for the SOP owner. */
export async function sopFeedback(tx: DbLike, a: { sopId: string; companyId: string; facilityId: string; userId: string | null; note: string }) {
  const sop = await tx.sop.findUniqueOrThrow({ where: { id: a.sopId } });
  return createTask(tx, {
    companyId: a.companyId,
    facilityId: a.facilityId,
    type: "sop_feedback",
    title: `SOP needs fixing: ${sop.title}`,
    detail: a.note,
    sourceTable: "Sop",
    sourceId: sop.id,
    assigneeUserId: sop.ownerId,
    groupCode: sop.ownerId ? null : "LEADS",
    channel: "inapp",
    url: `/sops/${sop.id}`,
    actorId: a.userId,
  });
}
