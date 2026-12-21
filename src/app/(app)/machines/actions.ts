"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureQr } from "@/lib/qr";
import { levelFromMachine } from "@/lib/training";

export async function saveMachine(formData: FormData) {
  const user = await requireUser("machines.edit");
  const id = String(formData.get("id") || "");
  const data = {
    code: String(formData.get("code")).trim().toUpperCase(),
    name: String(formData.get("name")).trim(),
    make: String(formData.get("make") || "") || null,
    model: String(formData.get("model") || "") || null,
    serial: String(formData.get("serial") || "") || null,
    departmentId: String(formData.get("departmentId") || "") || null,
    workCenterId: String(formData.get("workCenterId") || "") || null,
    criticality: String(formData.get("criticality") || "B"),
    qualificationRequired: formData.get("qualificationRequired") === "on",
    responsibleUserId: String(formData.get("responsibleUserId") || "") || null,
    commonIssues: String(formData.get("commonIssues") || "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    notes: String(formData.get("notes") || "") || null,
    photo: String(formData.get("photo") || "") || undefined,
  };
  if (!data.code || !data.name) throw new Error("Code and name are required");
  const m = id
    ? await db.machine.update({ where: { id }, data })
    : await db.$transaction(async (tx) => {
        const mm = await tx.machine.create({ data: { ...data, companyId: user.companyId, facilityId: user.facilityId } });
        await ensureQr(tx, user.companyId, "MCH", mm.id, mm.code);
        return mm;
      });
  revalidatePath("/machines");
  redirect(`/machines/${m.id}?saved=1`);
}

export async function setQualification(formData: FormData) {
  const user = await requireUser("machines.edit");
  const machineId = String(formData.get("machineId"));
  const userId = String(formData.get("userId"));
  const level = String(formData.get("level"));
  if (level === "NONE") await db.machineQualification.deleteMany({ where: { machineId, userId } });
  else
    await db.machineQualification.upsert({
      where: { machineId_userId: { machineId, userId } },
      create: { machineId, userId, level },
      update: { level },
    });
  await levelFromMachine(db, user.id, machineId, userId, level);
  revalidatePath(`/machines/${machineId}`);
}

export async function linkSop(formData: FormData) {
  await requireUser("sop.edit");
  const machineId = String(formData.get("machineId"));
  const sopId = String(formData.get("sopId"));
  if (formData.get("unlink")) await db.sopMachine.delete({ where: { sopId_machineId: { sopId, machineId } } });
  else await db.sopMachine.upsert({ where: { sopId_machineId: { sopId, machineId } }, create: { sopId, machineId }, update: {} });
  revalidatePath(`/machines/${machineId}`);
}
