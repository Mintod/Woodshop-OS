"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { LocationType } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureQr } from "@/lib/qr";

/** ORG-4/ORG-5: zone > rack > shelf > bin. The full code joins the segments (e.g. HW-A-3-12). */
export async function createLocation(formData: FormData) {
  const user = await requireUser("locations.edit");
  const parentId = String(formData.get("parentId") || "") || null;
  const seg = String(formData.get("segment")).trim().toUpperCase().replace(/\s+/g, "");
  const name = String(formData.get("name") || "").trim();
  const type = String(formData.get("type") || "SHELF") as LocationType;
  if (!seg) throw new Error("Code is required");
  const parent = parentId ? await db.location.findUniqueOrThrow({ where: { id: parentId } }) : null;
  if (parent && parent.facilityId !== user.facilityId) throw new Error("Wrong facility");
  const code = parent ? `${parent.code}-${seg}` : seg;
  await db.$transaction(async (tx) => {
    const loc = await tx.location.create({
      data: { companyId: user.companyId, facilityId: user.facilityId, parentId, code, name: name || code, type },
    });
    await ensureQr(tx, user.companyId, "LOC", loc.id);
  });
  revalidatePath("/locations");
  redirect(`/locations?added=${encodeURIComponent(code)}`);
}

export async function renameLocation(formData: FormData) {
  await requireUser("locations.edit");
  await db.location.update({ where: { id: String(formData.get("id")) }, data: { name: String(formData.get("name")) } });
  revalidatePath("/locations");
}

export async function archiveLocation(formData: FormData) {
  await requireUser("locations.edit");
  await db.location.update({ where: { id: String(formData.get("id")) }, data: { archivedAt: new Date() } });
  revalidatePath("/locations");
}
