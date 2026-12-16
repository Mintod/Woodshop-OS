"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SopType } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureDraft, publishVersion, saveDraftSteps, type StepInput } from "@/lib/sop";

export async function createSop(formData: FormData) {
  const user = await requireUser("sop.edit");
  const title = String(formData.get("title")).trim();
  const type = String(formData.get("type") || "OPERATING") as SopType;
  const machineId = String(formData.get("machineId") || "") || null;
  const companyWide = formData.get("companyWide") === "on";
  if (!title) throw new Error("Title is required");
  const sop = await db.$transaction(async (tx) => {
    const s = await tx.sop.create({ data: { companyId: user.companyId, facilityId: companyWide ? null : user.facilityId, title, type, ownerId: user.id } });
    await tx.sopVersion.create({ data: { sopId: s.id, version: 1, createdById: user.id } });
    if (machineId) await tx.sopMachine.create({ data: { sopId: s.id, machineId } });
    return s;
  });
  redirect(`/sops/${sop.id}/edit`);
}

/** SOP-8: save the draft built in the photo-first editor. */
export async function saveSopDraft(input: { sopId: string; title: string; type: SopType; requiresAck: boolean; changeNote: string; steps: StepInput[] }) {
  const user = await requireUser("sop.edit");
  const sop = await db.sop.findUniqueOrThrow({ where: { id: input.sopId } });
  if (sop.companyId !== user.companyId) throw new Error("Not found");
  await db.$transaction(async (tx) => {
    if (sop.title !== input.title || sop.type !== input.type) await tx.sop.update({ where: { id: sop.id }, data: { title: input.title, type: input.type } });
    const draft = await ensureDraft(tx, sop.id, user.id);
    await tx.sopVersion.update({ where: { id: draft.id }, data: { requiresAck: input.requiresAck, changeNote: input.changeNote || null } });
    await saveDraftSteps(tx, draft.id, input.steps.filter((s) => s.text.trim()));
  });
  revalidatePath(`/sops/${sop.id}`);
  return { ok: true };
}

export async function submitForReview(formData: FormData) {
  await requireUser("sop.edit");
  const versionId = String(formData.get("versionId"));
  const v = await db.sopVersion.update({ where: { id: versionId }, data: { status: "IN_REVIEW" } });
  revalidatePath(`/sops/${v.sopId}`);
  redirect(`/sops/${v.sopId}/edit?submitted=1`);
}

export async function publishSop(formData: FormData) {
  const user = await requireUser("sop.publish");
  const versionId = String(formData.get("versionId"));
  const v = await db.$transaction((tx) => publishVersion(tx, versionId, user.id));
  revalidatePath(`/sops/${v.sopId}`);
  redirect(`/sops/${v.sopId}?published=1`);
}

export async function archiveSop(formData: FormData) {
  await requireUser("sop.publish");
  await db.sop.update({ where: { id: String(formData.get("sopId")) }, data: { archivedAt: new Date() } });
  redirect("/sops");
}
