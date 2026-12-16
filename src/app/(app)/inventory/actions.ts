"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma, type StockingType } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureQr } from "@/lib/qr";

const dec = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : new Prisma.Decimal(String(v)));
const int = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Math.round(Number(v)));

export async function saveItem(formData: FormData) {
  const user = await requireUser("inventory.edit");
  const id = String(formData.get("id") || "");
  const data = {
    code: String(formData.get("code")).trim().toUpperCase(),
    name: String(formData.get("name")).trim(),
    category: String(formData.get("category")),
    uom: String(formData.get("uom") || "each"),
    stockingType: String(formData.get("stockingType") || "MIN_MAX") as StockingType,
    defaultSupplierId: String(formData.get("defaultSupplierId") || "") || null,
    supplierSku: String(formData.get("supplierSku") || "") || null,
    unitCost: dec(formData.get("unitCost")),
    leadTimeDays: int(formData.get("leadTimeDays")),
    hazardous: formData.get("hazardous") === "on",
    notes: String(formData.get("notes") || "") || null,
    photo: String(formData.get("photo") || "") || undefined,
  };
  if (!data.code || !data.name) throw new Error("Code and name are required");
  const item = id
    ? await db.item.update({ where: { id }, data })
    : await db.$transaction(async (tx) => {
        const it = await tx.item.create({ data: { ...data, companyId: user.companyId } });
        await ensureQr(tx, user.companyId, "ITM", it.id);
        return it;
      });
  revalidatePath("/inventory");
  redirect(`/inventory/${item.id}?saved=1`);
}

/** INV-4: stock an item at a location with its own min / max / reorder quantity. */
export async function saveItemLocation(formData: FormData) {
  const user = await requireUser("inventory.edit");
  const itemId = String(formData.get("itemId"));
  const locationId = String(formData.get("locationId"));
  const loc = await db.location.findUniqueOrThrow({ where: { id: locationId } });
  if (loc.facilityId !== user.facilityId) throw new Error("Wrong facility");
  const data = { minQty: dec(formData.get("minQty")), maxQty: dec(formData.get("maxQty")), reorderQty: dec(formData.get("reorderQty")) };
  await db.itemLocation.upsert({
    where: { itemId_locationId: { itemId, locationId } },
    create: { companyId: user.companyId, facilityId: user.facilityId, itemId, locationId, ...data },
    update: data,
  });
  revalidatePath(`/inventory/${itemId}`);
  redirect(`/inventory/${itemId}?saved=1`);
}

export async function archiveItem(formData: FormData) {
  await requireUser("inventory.edit");
  await db.item.update({ where: { id: String(formData.get("id")) }, data: { archivedAt: new Date() } });
  revalidatePath("/inventory");
  redirect("/inventory");
}
