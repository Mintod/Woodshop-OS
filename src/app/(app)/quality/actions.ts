"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { facilitySettings } from "@/lib/settings";

const refresh = () => ["/quality", "/quality/new", "/quality/setup", "/dashboard"].forEach((p) => revalidatePath(p));

/** Mark a problem solved, with what was changed. The next one moves up the list. */
export async function solveProblem(formData: FormData) {
  const user = await requireUser("quality.manage");
  const note = String(formData.get("note") || "").trim().slice(0, 500);
  const type = await db.qualityType.findFirst({ where: { id: String(formData.get("typeId")), facilityId: user.facilityId } });
  if (!type || !note) return;
  await db.qualityFix.create({ data: { companyId: user.companyId, facilityId: user.facilityId, typeId: type.id, note, solvedById: user.id } });
  refresh();
}

/** Undo a "solved" tapped by mistake; its entries count again. */
export async function reopenProblem(formData: FormData) {
  const user = await requireUser("quality.manage");
  await db.qualityFix.deleteMany({ where: { id: String(formData.get("fixId")), facilityId: user.facilityId } });
  refresh();
}

export async function addQualityType(formData: FormData) {
  const user = await requireUser("quality.manage");
  const name = String(formData.get("name") || "").trim().slice(0, 60);
  const kind = formData.get("kind") === "DOWNTIME" ? "DOWNTIME" : "DEFECT";
  if (!name) return;
  await db.qualityType.upsert({
    where: { facilityId_kind_name: { facilityId: user.facilityId, kind, name } },
    create: { companyId: user.companyId, facilityId: user.facilityId, kind, name },
    update: { archivedAt: null },
  });
  refresh();
}

export async function removeQualityType(formData: FormData) {
  const user = await requireUser("quality.manage");
  await db.qualityType.updateMany({ where: { id: String(formData.get("id")), facilityId: user.facilityId }, data: { archivedAt: new Date() } });
  refresh();
}

export async function saveHourlyCost(formData: FormData) {
  const user = await requireUser("quality.manage");
  const n = Number(formData.get("hourlyCost"));
  const f = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  await db.facility.update({ where: { id: f.id }, data: { settings: { ...facilitySettings(f.settings), qualityHourlyCost: Number.isFinite(n) && n > 0 && n < 10000 ? n : null } } });
  refresh();
}
