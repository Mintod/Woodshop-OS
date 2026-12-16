"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma, type ReplenishSource } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureQr } from "@/lib/qr";

/** Screen 8: create or edit a two-bin kanban card. New cards get bin A and B with their own QR. */
export async function saveCard(formData: FormData) {
  const user = await requireUser("kanban.edit");
  const id = String(formData.get("id") || "");
  const itemId = String(formData.get("itemId"));
  const locationId = String(formData.get("locationId"));
  const binQty = Number(formData.get("binQty"));
  const source = String(formData.get("source")) as ReplenishSource;
  const handlerGroupId = String(formData.get("handlerGroupId") || "") || null;
  const notes = String(formData.get("notes") || "") || null;
  const binCount = Math.min(3, Math.max(1, Number(formData.get("binCount") || 2)));
  if (!itemId || !locationId || !(binQty > 0)) throw new Error("Item, location and a bin quantity are required");
  const loc = await db.location.findUniqueOrThrow({ where: { id: locationId } });
  if (loc.facilityId !== user.facilityId) throw new Error("Wrong facility");

  const cardId = await db.$transaction(async (tx) => {
    let card;
    if (id) {
      card = await tx.kanbanCard.update({ where: { id }, data: { itemId, locationId, binQty: new Prisma.Decimal(binQty), source, handlerGroupId, notes } });
    } else {
      card = await tx.kanbanCard.create({
        data: { companyId: user.companyId, facilityId: user.facilityId, itemId, locationId, binQty: new Prisma.Decimal(binQty), source, handlerGroupId, notes },
      });
      for (const label of ["A", "B", "C"].slice(0, binCount)) {
        const bin = await tx.kanbanBin.create({ data: { companyId: user.companyId, kanbanCardId: card.id, label } });
        await ensureQr(tx, user.companyId, "BIN", bin.id);
      }
      await tx.item.update({ where: { id: itemId }, data: { stockingType: "KANBAN" } });
    }
    await tx.itemLocation.upsert({
      where: { itemId_locationId: { itemId, locationId } },
      create: { companyId: user.companyId, facilityId: user.facilityId, itemId, locationId },
      update: {},
    });
    return card.id;
  });
  revalidatePath("/kanban");
  redirect(`/kanban/${cardId}?saved=1`);
}

export async function archiveCard(formData: FormData) {
  await requireUser("kanban.edit");
  const id = String(formData.get("id"));
  await db.kanbanCard.update({ where: { id }, data: { archivedAt: new Date() } });
  revalidatePath("/kanban");
  redirect("/kanban");
}
