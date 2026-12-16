import { Prisma, type Role } from "@prisma/client";
import { db } from "@/lib/db";
import { seedFacilityDefaults } from "@/lib/setup";
import { ensureQr } from "@/lib/qr";
import { permissionsFor } from "@/lib/permissions";
import { postTxn } from "@/lib/inventory";
import type { SessionUser } from "@/lib/auth";

let n = 0;
export async function makeShop() {
  n++;
  const company = await db.company.create({ data: { name: `Test Co ${n}` } });
  const facility = await db.facility.create({ data: { companyId: company.id, name: `Shop ${n}`, code: `S${n}` } });
  await seedFacilityDefaults(db, company.id, facility.id);
  const loc = await db.location.create({ data: { companyId: company.id, facilityId: facility.id, code: `HW-${n}`, name: "Hardware", type: "SHELF" } });
  const item = await db.item.create({ data: { companyId: company.id, code: `SCR-${n}`, name: "Screws", category: "Hardware", uom: "each", stockingType: "KANBAN", leadTimeDays: 2 } });
  const card = await db.kanbanCard.create({ data: { companyId: company.id, facilityId: facility.id, itemId: item.id, locationId: loc.id, binQty: new Prisma.Decimal(100) } });
  const binA = await db.kanbanBin.create({ data: { companyId: company.id, kanbanCardId: card.id, label: "A" } });
  const binB = await db.kanbanBin.create({ data: { companyId: company.id, kanbanCardId: card.id, label: "B" } });
  const qrA = await ensureQr(db, company.id, "BIN", binA.id);
  await postTxn(db, { companyId: company.id, facilityId: facility.id, itemId: item.id, locationId: loc.id, qtyDelta: 200, type: "COUNT" });
  const machine = await db.machine.create({ data: { companyId: company.id, facilityId: facility.id, code: `M${n}`, name: "Widebelt", criticality: "A" } });
  return { company, facility, loc, item, card, binA, binB, qrA, machine };
}

export async function makeUser(shop: Awaited<ReturnType<typeof makeShop>>, name: string, roles: Role[], groups: string[] = []): Promise<SessionUser> {
  const u = await db.user.create({ data: { companyId: shop.company.id, name, memberships: { create: { facilityId: shop.facility.id } } } });
  for (const r of roles) await db.roleAssignment.create({ data: { userId: u.id, role: r, facilityId: shop.facility.id } });
  for (const g of groups) {
    const grp = await db.group.findUniqueOrThrow({ where: { facilityId_code: { facilityId: shop.facility.id, code: g } } });
    await db.groupMember.create({ data: { groupId: grp.id, userId: u.id } });
  }
  return {
    id: u.id,
    name,
    email: null,
    companyId: shop.company.id,
    facilityId: shop.facility.id,
    facilityName: shop.facility.name,
    facilities: [{ id: shop.facility.id, name: shop.facility.name, code: shop.facility.code }],
    roles,
    perms: permissionsFor(roles),
    mode: "floor",
  };
}
