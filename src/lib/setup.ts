import type { DbLike } from "./db";

/** Default departments and responder groups for a new facility (section 3, AND-2). */
export const DEFAULT_DEPARTMENTS = [
  { code: "MILL", name: "Mill" },
  { code: "BUILD", name: "Bench / Build" },
  { code: "SAND", name: "Sanding" },
  { code: "FIN", name: "Finishing" },
  { code: "PACK", name: "Packaging & Shipping" },
  { code: "MAINT", name: "Maintenance" },
  { code: "STORES", name: "Stores" },
];

export const DEFAULT_GROUPS = [
  { code: "MATERIAL", name: "Material handlers" },
  { code: "MAINT", name: "Maintenance" },
  { code: "LEADS", name: "Team leads" },
  { code: "MANAGERS", name: "Shop managers" },
  { code: "QUALITY", name: "Quality" },
  { code: "PURCHASING", name: "Purchasing" },
];

export async function seedFacilityDefaults(tx: DbLike, companyId: string, facilityId: string) {
  for (const d of DEFAULT_DEPARTMENTS)
    await tx.department.upsert({ where: { facilityId_code: { facilityId, code: d.code } }, create: { ...d, companyId, facilityId }, update: {} });
  for (const g of DEFAULT_GROUPS)
    await tx.group.upsert({ where: { facilityId_code: { facilityId, code: g.code } }, create: { ...g, companyId, facilityId }, update: {} });
}
