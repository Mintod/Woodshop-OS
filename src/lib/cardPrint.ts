import { db } from "./db";
import { fmtQty } from "./numbers";
import { ensureQr, qrSvg } from "./qr";
import { companyDefaultDesign, locationText, readDesign, type CardDesign, type CardFaceData, type CardField } from "./cardDesign";

export type DesignedCard = { cardId: string; design: CardDesign; faces: CardFaceData[]; locationCode: string; locationNote: string };

/**
 * Load kanban cards with everything their printed face needs: the saved design (or the
 * company default) and one face per bin, each with the bin's permanent QR (/s/BIN-…),
 * which opens the bin's scan page where Bin empty starts a reorder (KAN-2).
 */
export async function designedCards(companyId: string, facilityId: string, cardIds: string[] | null): Promise<DesignedCard[]> {
  const company = await db.company.findUniqueOrThrow({ where: { id: companyId } });
  const base = companyDefaultDesign(company.settings);
  const cards = await db.kanbanCard.findMany({
    where: { facilityId, archivedAt: null, ...(cardIds ? { id: { in: cardIds } } : {}) },
    include: { item: { include: { defaultSupplier: true } }, location: true, bins: { orderBy: { label: "asc" } } },
    orderBy: [{ location: { code: "asc" } }, { item: { name: "asc" } }],
  });
  const ils = await db.itemLocation.findMany({ where: { OR: cards.map((c) => ({ itemId: c.itemId, locationId: c.locationId })) } });
  const out: DesignedCard[] = [];
  for (const c of cards) {
    const design = readDesign(c.design, base);
    const il = ils.find((x) => x.itemId === c.itemId && x.locationId === c.locationId);
    const uom = c.item.uom;
    const lead = c.item.leadTimeDays ?? c.item.defaultSupplier?.leadTimeDays ?? null;
    const values: Partial<Record<CardField, string>> = {
      code: c.item.code,
      part: c.item.supplierSku ?? "",
      location: locationText(c.location.code, c.locationNote),
      binQty: `${fmtQty(c.binQty)} ${uom}`,
      reorderQty: `${fmtQty(il?.reorderQty ?? c.binQty)} ${uom}`,
      supplier: c.item.defaultSupplier?.name ?? { SUPPLIER: "Supplier", STORES: "Stores / overflow", IN_HOUSE: "Made in-house" }[c.source],
      leadTime: lead ? `${lead} day${lead === 1 ? "" : "s"}` : "",
      unitCost: c.item.unitCost ? `$${Number(c.item.unitCost).toFixed(2)}` : "",
      notes: c.notes ?? "",
    };
    const faces: CardFaceData[] = [];
    for (const b of c.bins) {
      const shortId = (await ensureQr(db, companyId, "BIN", b.id)).shortId;
      faces.push({ itemName: c.item.name, values, binLabel: b.label, binCount: c.bins.length, shortId, qrSvg: await qrSvg(shortId), itemPhotoId: c.item.photo });
    }
    out.push({ cardId: c.id, design, faces, locationCode: c.location.code, locationNote: c.locationNote ?? "" });
  }
  return out;
}
