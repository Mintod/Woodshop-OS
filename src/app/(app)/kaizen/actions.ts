"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { closeTasksForSource, notifyUsers } from "@/lib/tasks";

/** KZN-2: Submitted → Reviewing → Approved → Implementing → Completed, or Not now with a reason. */
export async function setKaizenStatus(formData: FormData) {
  const user = await requireUser("kaizen.review");
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  const reason = String(formData.get("reason") || "") || null;
  await db.$transaction(async (tx) => {
    const k = await tx.kaizen.update({ where: { id }, data: { status, statusReason: reason ?? undefined, ownerId: user.id } });
    if (status !== "SUBMITTED") await closeTasksForSource(tx, "Kaizen", id, user.id);
    if (k.submittedById && k.submittedById !== user.id) {
      await notifyUsers(tx, {
        companyId: k.companyId,
        userIds: [k.submittedById],
        title: `Your idea is now: ${status.toLowerCase().replace("_", " ")}`,
        body: reason ?? k.problem.slice(0, 80),
        url: `/kaizen#${k.id}`,
        push: false,
      });
    }
  });
  revalidatePath("/kaizen");
}
