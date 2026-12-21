import { ensureQr } from "./qr";
import type { DbLike } from "./db";
import { UNSET_LOCATION_CODE } from "./cardDesign";

export { UNSET_LOCATION_CODE };

export function cleanLocationCode(raw: string) {
  return raw.trim().toUpperCase().replace(/\s+/g, "-").replace(/[^A-Z0-9-]/g, "").slice(0, 40);
}

/**
 * Find a location by code in this facility, or create it (with its QR) if it's new.
 * Lets people type a location on a kanban card before the shelves are laid out.
 */
export async function findOrCreateLocation(tx: DbLike, companyId: string, facilityId: string, rawCode: string, name?: string) {
  const code = cleanLocationCode(rawCode) || UNSET_LOCATION_CODE;
  const existing = await tx.location.findUnique({ where: { facilityId_code: { facilityId, code } } });
  if (existing) {
    if (existing.archivedAt) return tx.location.update({ where: { id: existing.id }, data: { archivedAt: null } });
    return existing;
  }
  const loc = await tx.location.create({
    data: { companyId, facilityId, code, name: name || (code === UNSET_LOCATION_CODE ? "Location not set yet" : code), type: "SHELF" },
  });
  await ensureQr(tx, companyId, "LOC", loc.id);
  return loc;
}
