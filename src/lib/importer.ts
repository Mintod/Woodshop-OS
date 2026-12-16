import Papa from "papaparse";
import type { LocationType, Role, StockingType } from "@prisma/client";
import { db } from "./db";
import type { SessionUser } from "./auth";
import { ensureQr } from "./qr";
import { onHand, postTxn } from "./inventory";
import bcrypt from "bcryptjs";
import { pinLookup } from "./pin";
const hashPassword = (p: string) => bcrypt.hash(p, 10);
import { ROLE_LABELS } from "./permissions";

export type ImportKind = "items" | "locations" | "machines" | "users" | "audit";
export type ImportResult = { created: number; updated: number; errors: string[] };

export const IMPORT_COLUMNS: Record<ImportKind, string> = {
  items: "code,name,category,uom,stocking_type,supplier,supplier_sku,unit_cost,lead_time_days,location,min,max,on_hand",
  locations: "code,name,type,parent_code",
  machines: "code,name,make,model,serial,department,criticality,qualification_required,common_issues",
  users: "name,email,pin,roles,groups",
  audit: "code,area,item,status,priority,note",
};

const STOCKING: Record<string, StockingType> = { kanban: "KANBAN", "min/max": "MIN_MAX", minmax: "MIN_MAX", min_max: "MIN_MAX", lumber: "LUMBER", sheet: "SHEET", make_to_job: "MAKE_TO_JOB", non_stock: "NON_STOCK" };

/** Screen 23: CSV import for items, locations, machines, users and shop-walk audit findings (5S-6). */
export async function runImport(user: SessionUser, kind: ImportKind, csv: string): Promise<ImportResult> {
  const parsed = Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, "_") });
  const res: ImportResult = { created: 0, updated: 0, errors: parsed.errors.slice(0, 10).map((e) => `Row ${e.row}: ${e.message}`) };
  const rows = parsed.data;
  for (const [i, r] of rows.entries()) {
    const rowNo = i + 2;
    const v = (k: string) => (r[k] ?? "").trim();
    try {
      if (kind === "locations") {
        const code = v("code").toUpperCase();
        if (!code) throw new Error("code is required");
        const parent = v("parent_code") ? await db.location.findUnique({ where: { facilityId_code: { facilityId: user.facilityId, code: v("parent_code").toUpperCase() } } }) : null;
        if (v("parent_code") && !parent) throw new Error(`parent ${v("parent_code")} not found (list parents first)`);
        const type = (v("type").toUpperCase() || "SHELF") as LocationType;
        const existing = await db.location.findUnique({ where: { facilityId_code: { facilityId: user.facilityId, code } } });
        const loc = await db.location.upsert({
          where: { facilityId_code: { facilityId: user.facilityId, code } },
          create: { companyId: user.companyId, facilityId: user.facilityId, code, name: v("name") || code, type, parentId: parent?.id ?? null },
          update: { name: v("name") || code, type, parentId: parent?.id ?? null },
        });
        await ensureQr(db, user.companyId, "LOC", loc.id);
        existing ? res.updated++ : res.created++;
      } else if (kind === "items") {
        const code = v("code").toUpperCase();
        if (!code || !v("name")) throw new Error("code and name are required");
        let supplierId: string | null = null;
        if (v("supplier")) {
          const s = (await db.supplier.findFirst({ where: { companyId: user.companyId, name: { equals: v("supplier"), mode: "insensitive" } } })) ?? (await db.supplier.create({ data: { companyId: user.companyId, name: v("supplier") } }));
          supplierId = s.id;
        }
        const data = {
          name: v("name"),
          category: v("category") || "Hardware",
          uom: v("uom") || "each",
          stockingType: STOCKING[v("stocking_type").toLowerCase()] ?? "MIN_MAX",
          defaultSupplierId: supplierId,
          supplierSku: v("supplier_sku") || null,
          unitCost: v("unit_cost") ? v("unit_cost").replace(/[$,]/g, "") : null,
          leadTimeDays: v("lead_time_days") ? Number(v("lead_time_days")) : null,
        };
        const existing = await db.item.findUnique({ where: { companyId_code: { companyId: user.companyId, code } } });
        const item = await db.item.upsert({ where: { companyId_code: { companyId: user.companyId, code } }, create: { ...data, code, companyId: user.companyId }, update: data });
        await ensureQr(db, user.companyId, "ITM", item.id);
        if (v("location")) {
          const loc = await db.location.findUnique({ where: { facilityId_code: { facilityId: user.facilityId, code: v("location").toUpperCase() } } });
          if (!loc) throw new Error(`location ${v("location")} not found (import locations first)`);
          await db.itemLocation.upsert({
            where: { itemId_locationId: { itemId: item.id, locationId: loc.id } },
            create: { companyId: user.companyId, facilityId: user.facilityId, itemId: item.id, locationId: loc.id, minQty: v("min") || null, maxQty: v("max") || null },
            update: { minQty: v("min") || null, maxQty: v("max") || null },
          });
          if (v("on_hand")) {
            const target = Number(v("on_hand"));
            await db.$transaction(async (tx) => {
              const cur = await onHand(tx, item.id, loc.id);
              if (target !== cur) await postTxn(tx, { companyId: user.companyId, facilityId: user.facilityId, itemId: item.id, locationId: loc.id, qtyDelta: target - cur, type: "COUNT", userId: user.id, note: "CSV import starting count" });
            });
          }
        }
        existing ? res.updated++ : res.created++;
      } else if (kind === "machines") {
        const code = v("code").toUpperCase();
        if (!code || !v("name")) throw new Error("code and name are required");
        const dept = v("department")
          ? await db.department.findFirst({ where: { facilityId: user.facilityId, OR: [{ code: v("department").toUpperCase() }, { name: { equals: v("department"), mode: "insensitive" } }] } })
          : null;
        const data = {
          name: v("name"),
          make: v("make") || null,
          model: v("model") || null,
          serial: v("serial") || null,
          departmentId: dept?.id ?? null,
          criticality: ["A", "B", "C"].includes(v("criticality").toUpperCase()) ? v("criticality").toUpperCase() : "B",
          qualificationRequired: /^(y|yes|true|1)$/i.test(v("qualification_required")),
          commonIssues: v("common_issues").split("|").map((s) => s.trim()).filter(Boolean),
        };
        const existing = await db.machine.findUnique({ where: { facilityId_code: { facilityId: user.facilityId, code } } });
        const m = await db.machine.upsert({ where: { facilityId_code: { facilityId: user.facilityId, code } }, create: { ...data, code, companyId: user.companyId, facilityId: user.facilityId }, update: data });
        await ensureQr(db, user.companyId, "MCH", m.id, code);
        existing ? res.updated++ : res.created++;
      } else if (kind === "users") {
        if (!v("name")) throw new Error("name is required");
        const email = v("email").toLowerCase() || null;
        const pin = v("pin");
        if (pin && !/^\d{4,6}$/.test(pin)) throw new Error("pin must be 4-6 digits");
        const existing = email ? await db.user.findUnique({ where: { email } }) : await db.user.findFirst({ where: { companyId: user.companyId, name: v("name") } });
        if (pin) {
          const clash = await db.user.findFirst({ where: { companyId: user.companyId, pinLookup: pinLookup(pin), NOT: existing ? { id: existing.id } : undefined } });
          if (clash) throw new Error(`PIN already used by ${clash.name}`);
        }
        const data = { name: v("name"), email, ...(pin ? { pinLookup: pinLookup(pin), pinHash: await hashPassword(pin) } : {}) };
        const u = existing ? await db.user.update({ where: { id: existing.id }, data }) : await db.user.create({ data: { ...data, companyId: user.companyId } });
        await db.facilityMembership.upsert({ where: { userId_facilityId: { userId: u.id, facilityId: user.facilityId } }, create: { userId: u.id, facilityId: user.facilityId, isDefault: true }, update: {} });
        const labels = Object.entries(ROLE_LABELS);
        for (const raw of (v("roles") || "builder").split("|")) {
          const want = raw.trim().toLowerCase();
          const role = labels.find(([k, l]) => k.toLowerCase() === want.replace(/\s+/g, "_") || l.toLowerCase() === want)?.[0] as Role | undefined;
          if (!role || role === "ADMIN" || role === "EXECUTIVE") continue;
          const has = await db.roleAssignment.findFirst({ where: { userId: u.id, role, facilityId: user.facilityId } });
          if (!has) await db.roleAssignment.create({ data: { userId: u.id, role, facilityId: user.facilityId } });
        }
        for (const g of v("groups").split("|").map((s) => s.trim()).filter(Boolean)) {
          const grp = await db.group.findFirst({ where: { facilityId: user.facilityId, OR: [{ code: g.toUpperCase() }, { name: { equals: g, mode: "insensitive" } }] } });
          if (grp) await db.groupMember.upsert({ where: { groupId_userId: { groupId: grp.id, userId: u.id } }, create: { groupId: grp.id, userId: u.id }, update: {} });
        }
        await ensureQr(db, user.companyId, "EMP", u.id);
        existing ? res.updated++ : res.created++;
      } else if (kind === "audit") {
        const status = v("status").toLowerCase();
        if (status === "ok" || !status) continue;
        const problem = [v("item"), v("note")].filter(Boolean).join(": ");
        if (!problem) continue;
        await db.kaizen.create({
          data: {
            companyId: user.companyId,
            facilityId: user.facilityId,
            problem: `${v("code") ? `[${v("code")}] ` : ""}${problem}`,
            idea: status === "idea" ? v("note") || null : null,
            area: v("area") || null,
            status: "SUBMITTED",
            statusReason: v("priority") ? `Shop walk priority: ${v("priority").toUpperCase()}` : null,
            submittedById: user.id,
          },
        });
        res.created++;
      }
    } catch (e) {
      res.errors.push(`Row ${rowNo}: ${(e as Error).message}`);
    }
  }
  return res;
}
