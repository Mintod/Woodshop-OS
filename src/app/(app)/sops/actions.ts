"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, type SessionUser } from "@/lib/auth";
import { db, type DbLike } from "@/lib/db";
import { ensureDraft, publishVersion, saveDraftSteps } from "@/lib/sop";
import { SOP_TYPES } from "@/lib/sopTypes";
import { cleanVideoUrl } from "@/lib/sopVideo";

type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

const typeSchema = z.enum(SOP_TYPES as [string, ...string[]]).transform((t) => t as (typeof SOP_TYPES)[number]);
const newSchema = z.object({
  title: z.string().trim().min(1, "Give the SOP a title.").max(200, "The title is too long."),
  type: typeSchema,
  machineIds: z.array(z.string()).max(200),
  companyWide: z.boolean(),
});
const draftSchema = z.object({
  sopId: z.string(),
  title: newSchema.shape.title,
  type: typeSchema,
  machineIds: newSchema.shape.machineIds,
  requiresAck: z.boolean(),
  changeNote: z.string().max(500, "The change note is too long."),
  steps: z
    .array(
      z.object({
        text: z.string().max(4000, "One of the steps is too long."),
        keyPoint: z.string().max(2000, "One of the key points is too long."),
        safety: z.string().max(2000, "One of the safety callouts is too long."),
        photoId: z.string().nullable(),
        videoUrl: z.string().max(1000, "One of the video links is too long."),
        settings: z.array(z.tuple([z.string(), z.string()])),
      }),
    )
    .max(200, "An SOP can have up to 200 steps."),
});
export type SopDraftInput = z.input<typeof draftSchema>;

/** Server actions hide thrown messages in production, so expected problems are returned instead. */
class SopError extends Error {}
async function attempt<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    if (e instanceof SopError) return { ok: false, message: e.message };
    if (e instanceof z.ZodError) return { ok: false, message: e.issues[0]?.message ?? "Check the SOP and try again." };
    throw e;
  }
}

async function ownSop(tx: DbLike, user: SessionUser, sopId: string) {
  const sop = await tx.sop.findUnique({ where: { id: sopId } });
  if (!sop || sop.companyId !== user.companyId) throw new SopError("That SOP was not found.");
  return sop;
}

/** Replace the links to this facility's machines. Links to other facilities' machines stay as they are. */
async function setMachines(tx: DbLike, user: SessionUser, sopId: string, machineIds: string[]) {
  const here = await tx.machine.findMany({ where: { facilityId: user.facilityId }, select: { id: true } });
  const keep = here.map((m) => m.id).filter((id) => machineIds.includes(id));
  await tx.sopMachine.deleteMany({ where: { sopId, machineId: { in: here.map((m) => m.id) } } });
  if (keep.length) await tx.sopMachine.createMany({ data: keep.map((machineId) => ({ sopId, machineId })) });
}

export async function createSop(input: z.input<typeof newSchema>) {
  const user = await requireUser("sop.edit");
  return attempt(async () => {
    const d = newSchema.parse(input);
    const sop = await db.$transaction(async (tx) => {
      const s = await tx.sop.create({ data: { companyId: user.companyId, facilityId: d.companyWide ? null : user.facilityId, title: d.title, type: d.type, ownerId: user.id } });
      await tx.sopVersion.create({ data: { sopId: s.id, version: 1, createdById: user.id } });
      await setMachines(tx, user, s.id, d.machineIds);
      return s;
    });
    revalidatePath("/sops");
    return { id: sop.id };
  });
}

/** SOP-8: save the draft built in the editor, then optionally send it for review or publish it. */
export async function saveSopDraft(input: SopDraftInput, then: "save" | "review" | "publish" = "save") {
  const user = await requireUser(then === "publish" ? "sop.publish" : "sop.edit");
  return attempt(async () => {
    const d = draftSchema.parse(input);
    const steps = d.steps
      .map((s, i) => {
        const videoUrl = cleanVideoUrl(s.videoUrl);
        if (s.videoUrl.trim() && !videoUrl) throw new SopError(`The video link on step ${i + 1} isn't a web address. Paste the full link, starting with https://`);
        return { ...s, text: s.text.trim(), videoUrl, settings: s.settings.filter(([k]) => k.trim()) };
      })
      .filter((s) => s.text || s.photoId || s.videoUrl || s.keyPoint.trim() || s.safety.trim() || s.settings.length);
    if (then !== "save" && !steps.length) throw new SopError("Add at least one step first.");
    const photoIds = [...new Set(steps.flatMap((s) => (s.photoId ? [s.photoId] : [])))];
    if ((await db.attachment.count({ where: { id: { in: photoIds }, companyId: user.companyId } })) !== photoIds.length) throw new SopError("One of the photos was not found. Add it again.");

    await db.$transaction(async (tx) => {
      const sop = await ownSop(tx, user, d.sopId);
      if (sop.archivedAt) throw new SopError("This SOP is inactive. Make it active again before editing it.");
      await tx.sop.update({ where: { id: sop.id }, data: { title: d.title, type: d.type } });
      await setMachines(tx, user, sop.id, d.machineIds);
      const draft = await ensureDraft(tx, sop.id, user.id);
      await tx.sopVersion.update({ where: { id: draft.id }, data: { requiresAck: d.requiresAck, changeNote: d.changeNote || null, ...(then === "review" ? { status: "IN_REVIEW" as const } : {}) } });
      await saveDraftSteps(tx, draft.id, steps);
      if (then === "publish") await publishVersion(tx, draft.id, user.id);
    }, { timeout: 20_000 });
    revalidatePath(`/sops/${d.sopId}`);
    revalidatePath("/sops");
    return {};
  });
}

/** Active / inactive switch. Inactive SOPs disappear from the floor but keep their history. */
export async function setSopActive(formData: FormData) {
  const user = await requireUser("sop.publish");
  const active = formData.get("active") === "1";
  const sop = await ownSop(db, user, String(formData.get("sopId")));
  await db.sop.update({ where: { id: sop.id }, data: { archivedAt: active ? null : new Date() } });
  revalidatePath("/sops");
  redirect(active ? `/sops/${sop.id}` : "/sops");
}
