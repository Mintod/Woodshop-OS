"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

const minutes = (v: FormDataEntryValue | null) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 10000 ? n : null;
};
const refresh = () => revalidatePath("/timer", "layout");

/** Add a piece or stage, or bring back one removed under the same name. */
export async function addStandard(formData: FormData) {
  const user = await requireUser("timer.manage");
  const name = String(formData.get("name") || "").trim().slice(0, 80);
  if (!name) return;
  const targetMinutes = minutes(formData.get("targetMinutes"));
  await db.workStandard.upsert({
    where: { facilityId_name: { facilityId: user.facilityId, name } },
    create: { companyId: user.companyId, facilityId: user.facilityId, name, targetMinutes },
    update: { archivedAt: null, targetMinutes },
  });
  refresh();
}

const own = (formData: FormData, facilityId: string) => ({ id: String(formData.get("id")), facilityId });

/** Change a target. Timers already running keep the one they started with. */
export async function saveStandard(formData: FormData) {
  const user = await requireUser("timer.manage");
  await db.workStandard.updateMany({ where: own(formData, user.facilityId), data: { targetMinutes: minutes(formData.get("targetMinutes")) } });
  refresh();
}

// Separate actions, because a button's own name and value are not sent to a server action.
export async function targetFromAverage(formData: FormData) {
  const user = await requireUser("timer.manage");
  const average = minutes(formData.get("average"));
  if (average) await db.workStandard.updateMany({ where: own(formData, user.facilityId), data: { targetMinutes: average } });
  refresh();
}

export async function removeStandard(formData: FormData) {
  const user = await requireUser("timer.manage");
  await db.workStandard.updateMany({ where: own(formData, user.facilityId), data: { archivedAt: new Date() } });
  refresh();
}
