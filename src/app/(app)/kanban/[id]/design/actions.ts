"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { cardDesignSchema, type CardDesign } from "@/lib/cardDesign";
import { findOrCreateLocation } from "@/lib/locations";

/** Save a kanban card's print design. Optionally make it the company default or apply it to every card here. */
export async function saveCardDesign(
  cardId: string,
  design: CardDesign,
  opts: { makeDefault?: boolean; applyToAll?: boolean } = {},
  where?: { locationCode: string; locationNote: string },
) {
  const user = await requireUser("kanban.edit");
  const parsed = cardDesignSchema.safeParse(design);
  if (!parsed.success) return { ok: false as const, message: "Some card settings are not valid. Check the text lengths and color." };
  const d = parsed.data;
  const card = await db.kanbanCard.findUnique({ where: { id: cardId } });
  if (!card || card.facilityId !== user.facilityId) return { ok: false as const, message: "Card not found in this facility." };
  if (d.photo === "custom" && d.photoId) {
    const att = await db.attachment.findUnique({ where: { id: d.photoId }, select: { companyId: true } });
    if (!att || att.companyId !== user.companyId) return { ok: false as const, message: "That photo was not found." };
  }
  // Per-card text and photo stay on this card; layout and style can be shared.
  const shared = { ...d, title: "", subtitle: "", extra: "", photo: d.photo === "custom" ? ("item" as const) : d.photo, photoId: null };
  await db.$transaction(async (tx) => {
    // The card's location can be typed here too; a new code is created, blank = not set yet.
    const loc = where ? await findOrCreateLocation(tx, user.companyId, user.facilityId, where.locationCode) : null;
    await tx.kanbanCard.update({
      where: { id: cardId },
      data: { design: d, ...(where ? { locationId: loc!.id, locationNote: where.locationNote.trim().slice(0, 80) || null } : {}) },
    });
    if (loc)
      await tx.itemLocation.upsert({
        where: { itemId_locationId: { itemId: card.itemId, locationId: loc.id } },
        create: { companyId: user.companyId, facilityId: user.facilityId, itemId: card.itemId, locationId: loc.id },
        update: {},
      });
    await tx.auditLog.create({ data: { companyId: user.companyId, tableName: "KanbanCard", recordId: cardId, action: "design", after: d, userId: user.id } });
    if (opts.makeDefault) {
      if (!user.perms.has("settings.edit")) throw new Error("Only managers can change the default card design");
      const company = await tx.company.findUniqueOrThrow({ where: { id: user.companyId } });
      const settings = { ...((company.settings as Record<string, unknown>) ?? {}), kanbanCardDesign: shared };
      await tx.company.update({ where: { id: user.companyId }, data: { settings } });
      await tx.auditLog.create({ data: { companyId: user.companyId, tableName: "Company", recordId: user.companyId, action: "kanbanCardDesign", after: shared, userId: user.id } });
    }
    if (opts.applyToAll) {
      const others = await tx.kanbanCard.findMany({ where: { facilityId: user.facilityId, archivedAt: null, id: { not: cardId } } });
      for (const o of others) {
        const own = (o.design ?? {}) as Partial<CardDesign>;
        // Keep each card's own title, subtitle, extra line and custom photo.
        const keep = { title: own.title ?? "", subtitle: own.subtitle ?? "", extra: own.extra ?? "", ...(own.photo === "custom" ? { photo: "custom" as const, photoId: own.photoId ?? null } : { photo: shared.photo, photoId: null }) };
        await tx.kanbanCard.update({ where: { id: o.id }, data: { design: { ...shared, ...keep } } });
      }
    }
  });
  revalidatePath(`/kanban/${cardId}`);
  revalidatePath("/kanban");
  return { ok: true as const };
}
