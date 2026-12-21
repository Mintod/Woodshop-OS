"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addStarterSkills, setLevel, setWantsToLearn } from "@/lib/training";

const refresh = () => revalidatePath("/training", "layout");

export async function changeLevel(skillId: string, userId: string, level: number) {
  const user = await requireUser("training.manage");
  await db.$transaction((tx) => setLevel(tx, user, skillId, userId, level));
  refresh();
}

export async function wantToLearn(formData: FormData) {
  const user = await requireUser("training.view");
  await setWantsToLearn(db, user, String(formData.get("skillId")), formData.get("wants") === "1");
  refresh();
}

export async function startMatrix() {
  const user = await requireUser("training.manage");
  await db.$transaction((tx) => addStarterSkills(tx, user), { timeout: 20_000 });
  refresh();
}

/** Add a skill, or bring back one that was removed under the same name. */
export async function addSkill(formData: FormData) {
  const user = await requireUser("training.manage");
  const name = String(formData.get("name") || "").trim().slice(0, 60);
  if (!name) return;
  await db.skill.upsert({
    where: { facilityId_name: { facilityId: user.facilityId, name } },
    create: { companyId: user.companyId, facilityId: user.facilityId, name },
    update: { archivedAt: null },
  });
  refresh();
}

export async function saveSkill(formData: FormData) {
  const user = await requireUser("training.manage");
  const id = String(formData.get("id"));
  const skill = await db.skill.findFirst({ where: { id, facilityId: user.facilityId } });
  if (!skill) redirect("/training");
  const name = String(formData.get("name") || "").trim().slice(0, 60) || skill.name;
  const clash = await db.skill.findFirst({ where: { facilityId: user.facilityId, name, id: { not: id } } });
  if (clash) redirect(`/training/${id}?err=name`);
  const sopId = String(formData.get("sopId") || "") || null;
  const sop = sopId ? await db.sop.findFirst({ where: { id: sopId, companyId: user.companyId } }) : null;
  const n = Math.round(Number(formData.get("requiredPeople")));
  await db.skill.update({ where: { id }, data: { name, sopId: sop?.id ?? null, requiredPeople: Number.isFinite(n) ? Math.min(99, Math.max(1, n)) : skill.requiredPeople } });
  refresh();
  redirect(`/training/${id}?saved=1`);
}

/** Its own action, because a button's name and value are not sent to a server action. */
export async function removeSkill(formData: FormData) {
  const user = await requireUser("training.manage");
  await db.skill.updateMany({ where: { id: String(formData.get("id")), facilityId: user.facilityId }, data: { archivedAt: new Date() } });
  refresh();
  redirect("/training");
}
