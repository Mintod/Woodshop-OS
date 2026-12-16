"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { replaceQr, normalizeCode } from "@/lib/qr";

/** QR-6: replace a lost or damaged label. The old ID resolves to a "label replaced" notice. */
export async function replaceLabel(formData: FormData) {
  const user = await requireUser("labels.print");
  const code = normalizeCode(String(formData.get("code")));
  const qr = await db.qrCode.findUnique({ where: { shortId: code } });
  if (!qr || qr.companyId !== user.companyId || qr.status !== "active") redirect(`/labels?code=${encodeURIComponent(code)}&err=1`);
  const fresh = await db.$transaction((tx) => replaceQr(tx, qr!.id));
  revalidatePath("/labels");
  redirect(`/labels/print?format=5163&type=${fresh.type}&ids=${fresh.recordId}`);
}
