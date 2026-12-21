"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { outputInput, saveOutput, saveTargets, shopToday, targetsInput } from "@/lib/output";

export type SaveState = { ok: boolean; message: string } | null;

export async function saveDay(_: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser("output.enter");
  const parsed = outputInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const f = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  if (parsed.data.date > shopToday(f.timeZone)) return { ok: false, message: "That date is in the future" };
  await saveOutput(db, user, parsed.data);
  revalidatePath("/dashboard");
  return { ok: true, message: "Saved" };
}

export async function saveDailyTargets(_: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser("settings.edit");
  const parsed = targetsInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  await saveTargets(db, user, parsed.data);
  revalidatePath("/dashboard");
  return { ok: true, message: "Targets saved" };
}
