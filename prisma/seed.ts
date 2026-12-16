/**
 * Seed: one company, the Joy Valley facility with default departments and responder groups,
 * an admin account, and (unless SEED_DEMO=0) demo people, locations, items, kanban cards,
 * machines and an SOP so the app can be tried right away.
 *
 *   npm run db:seed
 *
 * Env: SEED_COMPANY_NAME, SEED_FACILITY_NAME, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_DEMO
 */
import bcrypt from "bcryptjs";
import { Prisma, type Role } from "@prisma/client";
import { db } from "../src/lib/db";
import { ensureQr } from "../src/lib/qr";
import { pinLookup } from "../src/lib/pin";
import { seedFacilityDefaults } from "../src/lib/setup";
import { postTxn } from "../src/lib/inventory";

async function main() {
  const companyName = process.env.SEED_COMPANY_NAME ?? "Joy Valley Workshop";
  const facilityName = process.env.SEED_FACILITY_NAME ?? "Joy Valley";
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "changeme123";
  const demo = process.env.SEED_DEMO !== "0";

  if (await db.company.findFirst()) {
    console.log("Database already has a company; seed skipped.");
    return;
  }

  const company = await db.company.create({ data: { name: companyName } });
  const facility = await db.facility.create({ data: { companyId: company.id, name: facilityName, code: "JV", timeZone: "America/New_York" } });
  await seedFacilityDefaults(db, company.id, facility.id);
  const cid = company.id;
  const fid = facility.id;
  const group = async (code: string) => (await db.group.findUniqueOrThrow({ where: { facilityId_code: { facilityId: fid, code } } })).id;
  const dept = async (code: string) => (await db.department.findUniqueOrThrow({ where: { facilityId_code: { facilityId: fid, code } } })).id;

  async function person(name: string, opts: { email?: string; password?: string; pin?: string; roles: Role[]; groups?: string[] }) {
    const u = await db.user.create({
      data: {
        companyId: cid,
        name,
        email: opts.email ?? null,
        passwordHash: opts.password ? await bcrypt.hash(opts.password, 10) : null,
        pinLookup: opts.pin ? pinLookup(opts.pin) : null,
        pinHash: opts.pin ? await bcrypt.hash(opts.pin, 10) : null,
        memberships: { create: { facilityId: fid, isDefault: true } },
      },
    });
    for (const r of opts.roles) await db.roleAssignment.create({ data: { userId: u.id, role: r, facilityId: r === "ADMIN" || r === "EXECUTIVE" ? null : fid } });
    for (const g of opts.groups ?? []) await db.groupMember.create({ data: { groupId: await group(g), userId: u.id } });
    await ensureQr(db, cid, "EMP", u.id);
    return u;
  }

  const admin = await person("Hunter (admin)", { email: adminEmail, password: adminPassword, pin: demo ? "9999" : undefined, roles: ["ADMIN", "SHOP_MANAGER"], groups: ["MANAGERS", "LEADS"] });
  console.log(`Admin: ${adminEmail} / ${adminPassword}${demo ? " (PIN 9999)" : ""}`);
  if (!demo) return;

  // ---- demo people (PINs for shop tablets)
  const sam = await person("Sam Builder", { pin: "1111", roles: ["BUILDER"] });
  const jo = await person("Jo Finisher", { pin: "2222", roles: ["FINISHER"] });
  const max = await person("Max Material", { pin: "3333", email: "material@example.com", password: "changeme123", roles: ["MATERIAL_HANDLER"], groups: ["MATERIAL"] });
  const tess = await person("Tess Tech", { pin: "4444", email: "maint@example.com", password: "changeme123", roles: ["MAINT_TECH"], groups: ["MAINT"] });
  const lee = await person("Lee Lead", { pin: "5555", email: "lead@example.com", password: "changeme123", roles: ["TEAM_LEAD"], groups: ["LEADS"] });

  // ---- work centers
  const wcs: [string, string, "BENCH" | "BOOTH" | "MACHINE", string, string | null][] = [
    ["B01", "Bench 1", "BENCH", "BUILD", null],
    ["B02", "Bench 2", "BENCH", "BUILD", null],
    ["B03", "Bench 3", "BENCH", "BUILD", null],
    ["B04", "Bench 4", "BENCH", "BUILD", null],
    ["PB1", "Paint Booth 1", "BOOTH", "FIN", "paint"],
    ["PB2", "Paint Booth 2", "BOOTH", "FIN", "paint"],
    ["LB1", "Lacquer Booth", "BOOTH", "FIN", "lacquer"],
  ];
  for (const [code, name, type, d, finishType] of wcs) {
    const wc = await db.workCenter.create({ data: { companyId: cid, facilityId: fid, code, name, type, departmentId: await dept(d), finishType } });
    await ensureQr(db, cid, "WC", wc.id, code);
  }

  // ---- locations: zone > rack > shelf
  async function loc(code: string, name: string, type: "ZONE" | "RACK" | "SHELF" | "BIN", parentCode?: string) {
    const parent = parentCode ? await db.location.findUniqueOrThrow({ where: { facilityId_code: { facilityId: fid, code: parentCode } } }) : null;
    const l = await db.location.create({ data: { companyId: cid, facilityId: fid, code, name, type, parentId: parent?.id ?? null } });
    await ensureQr(db, cid, "LOC", l.id);
    return l;
  }
  await loc("HW", "Hardware wall", "ZONE");
  await loc("HW-A", "Hardware rack A", "RACK", "HW");
  const hwA1 = await loc("HW-A-1", "Rack A shelf 1 (screws)", "SHELF", "HW-A");
  const hwA2 = await loc("HW-A-2", "Rack A shelf 2 (slides, hinges)", "SHELF", "HW-A");
  await loc("CON", "Consumables cabinet", "ZONE");
  const con1 = await loc("CON-1", "Abrasives shelf", "SHELF", "CON");
  const con2 = await loc("CON-2", "Glue and tape shelf", "SHELF", "CON");
  await loc("FIN", "Finishing storage", "ZONE");
  const fin1 = await loc("FIN-1", "Flammables cabinet", "SHELF", "FIN");
  await loc("LUM", "Lumber rack", "ZONE");
  await loc("LUM-1", "Bay 1: 4/4 hard maple", "RACK", "LUM");
  await loc("STO", "Stores / overflow", "ZONE");
  const sto = await loc("STO-1", "Overflow shelf", "SHELF", "STO");

  // ---- suppliers and items
  const richelieu = await db.supplier.create({ data: { companyId: cid, name: "Hardware Supplier Co.", leadTimeDays: 5 } });
  const abrasives = await db.supplier.create({ data: { companyId: cid, name: "Abrasives Direct", leadTimeDays: 3 } });
  const finishes = await db.supplier.create({ data: { companyId: cid, name: "Finish Supply", leadTimeDays: 7 } });
  async function item(code: string, name: string, category: string, uom: string, supplierId: string, cost: number, lead: number) {
    const it = await db.item.create({
      data: { companyId: cid, code, name, category, uom, defaultSupplierId: supplierId, unitCost: new Prisma.Decimal(cost), leadTimeDays: lead, stockingType: "KANBAN" },
    });
    await ensureQr(db, cid, "ITM", it.id);
    return it;
  }
  const screws = await item("HW-SCR-125", '#8 x 1-1/4" pocket screws', "Hardware", "each", richelieu.id, 0.03, 5);
  const screws2 = await item("HW-SCR-058", '#6 x 5/8" drawer front screws', "Hardware", "each", richelieu.id, 0.02, 5);
  const slides = await item("HW-SLD-18", '18" full-extension drawer slides', "Hardware", "pair", richelieu.id, 9.5, 7);
  const hinges = await item("HW-HNG-110", "110° soft-close hinges", "Hardware", "each", richelieu.id, 2.1, 7);
  const p120 = await item("CON-SND-120", "120 grit 5\" discs", "Consumables", "each", abrasives.id, 0.35, 3);
  const p180 = await item("CON-SND-180", "180 grit 5\" discs", "Consumables", "each", abrasives.id, 0.35, 3);
  const glue = await item("CON-GLU-TB2", "Titebond II (gallon)", "Consumables", "gallon", abrasives.id, 28, 3);
  const lacquer = await item("FIN-LAC-SAT", "Pre-cat lacquer, satin (5 gal)", "Finishing materials", "pail", finishes.id, 210, 7);
  await db.item.update({ where: { id: lacquer.id }, data: { stockingType: "MIN_MAX", hazardous: true } });

  async function card(itemId: string, locationId: string, binQty: number, onHandQty: number, source: "SUPPLIER" | "STORES" = "SUPPLIER") {
    const c = await db.kanbanCard.create({ data: { companyId: cid, facilityId: fid, itemId, locationId, binQty: new Prisma.Decimal(binQty), source } });
    for (const label of ["A", "B"]) {
      const b = await db.kanbanBin.create({ data: { companyId: cid, kanbanCardId: c.id, label } });
      await ensureQr(db, cid, "BIN", b.id);
    }
    await db.itemLocation.create({ data: { companyId: cid, facilityId: fid, itemId, locationId } });
    await postTxn(db, { companyId: cid, facilityId: fid, itemId, locationId, qtyDelta: onHandQty, type: "COUNT", userId: admin.id, note: "Starting count" });
  }
  await card(screws.id, hwA1.id, 500, 1000);
  await card(screws2.id, hwA1.id, 250, 500);
  await card(slides.id, hwA2.id, 10, 20);
  await card(hinges.id, hwA2.id, 20, 40);
  await card(p120.id, con1.id, 50, 100);
  await card(p180.id, con1.id, 50, 100);
  await card(glue.id, con2.id, 1, 2, "STORES");
  // min/max item
  await db.itemLocation.create({ data: { companyId: cid, facilityId: fid, itemId: lacquer.id, locationId: fin1.id, minQty: new Prisma.Decimal(1), maxQty: new Prisma.Decimal(4) } });
  await postTxn(db, { companyId: cid, facilityId: fid, itemId: lacquer.id, locationId: fin1.id, qtyDelta: 3, type: "COUNT", userId: admin.id, note: "Starting count" });
  await db.itemLocation.create({ data: { companyId: cid, facilityId: fid, itemId: glue.id, locationId: sto.id, minQty: new Prisma.Decimal(2), maxQty: new Prisma.Decimal(6) } });
  await postTxn(db, { companyId: cid, facilityId: fid, itemId: glue.id, locationId: sto.id, qtyDelta: 4, type: "COUNT", userId: admin.id, note: "Starting count" });

  // ---- machines
  async function machine(code: string, name: string, make: string, model: string, d: string, crit: string, issues: string[], qual = false) {
    const m = await db.machine.create({
      data: { companyId: cid, facilityId: fid, code, name, make, model, departmentId: await dept(d), criticality: crit, commonIssues: issues, qualificationRequired: qual, responsibleUserId: tess.id },
    });
    await ensureQr(db, cid, "MCH", m.id, code);
    return m;
  }
  const dt65 = await machine("DT65", "Dovetail machine", "Powermatic", "DT65", "BUILD", "A", ["Joints too loose", "Joints too tight", "Tearout on drawer sides", "Bit chatter / noise", "Air clamps not holding"], true);
  const wb = await machine("WB01", "Widebelt sander", "SCM", "Sandya", "SAND", "A", ["Belt tracking off", "Belt torn or loading up", "Conveyor slipping", "Dust collection weak", "Snipe on parts"], true);
  const ts = await machine("TS01", "Table saw", "SawStop", "PCS 3HP", "MILL", "B", ["Blade dull / burning", "Fence out of square", "Brake cartridge fired", "Dust collection weak"]);
  await machine("PL01", "Planer", "Powermatic", "209HH", "MILL", "B", ["Snipe", "Knives dull", "Feed rollers slipping"]);
  await machine("CNC1", "CNC router", "ShopSabre", "4896", "MILL", "A", ["Spindle noise", "Vacuum hold-down weak", "Parts out of size", "Tool change failed"], true);
  for (const m of [dt65, wb]) {
    await db.machineQualification.create({ data: { machineId: m.id, userId: sam.id, level: "QUALIFIED" } });
    await db.machineQualification.create({ data: { machineId: m.id, userId: lee.id, level: "TRAINER" } });
  }
  await db.machineQualification.create({ data: { machineId: ts.id, userId: sam.id, level: "QUALIFIED" } });

  // ---- SOP
  const sop = await db.sop.create({ data: { companyId: cid, facilityId: fid, title: "Half-blind dovetail setup: drawer boxes", type: "SETUP", ownerId: lee.id } });
  await db.sopMachine.create({ data: { sopId: sop.id, machineId: dt65.id } });
  await db.sopVersion.create({
    data: {
      sopId: sop.id,
      version: 1,
      status: "PUBLISHED",
      requiresAck: true,
      publishedAt: new Date(),
      publishedById: admin.id,
      createdById: lee.id,
      changeNote: "First version (demo)",
      steps: {
        create: [
          { sequence: 1, text: "Lock out the machine and check the half-blind template is installed.", safety: "Unplug or lock out before touching bits." },
          { sequence: 2, text: "Install the 1/2 in dovetail bit and set the depth.", settings: [["Bit", '1/2" 14° dovetail'], ["Depth of cut", '0.375"'], ["Air pressure", "90 psi"]], keyPoint: "Depth controls fit: deeper = tighter." },
          { sequence: 3, text: "Cut a test joint in scrap of the same thickness as the drawer sides.", keyPoint: "Same species and thickness as the job." },
          { sequence: 4, text: "Check fit: snug by hand, no gaps, flush at the baseline.", keyPoint: "Too loose: increase depth 0.005 in. Too tight: decrease." },
          { sequence: 5, text: "Run the drawer parts, fronts face down, sides face out. Mark each pair." },
        ],
      },
    },
  });
  const sop2 = await db.sop.create({ data: { companyId: cid, facilityId: fid, title: "Widebelt sander: daily start-up check", type: "OPERATING", ownerId: tess.id } });
  await db.sopMachine.create({ data: { sopId: sop2.id, machineId: wb.id } });
  await db.sopVersion.create({
    data: {
      sopId: sop2.id,
      version: 1,
      status: "PUBLISHED",
      publishedAt: new Date(),
      publishedById: admin.id,
      steps: {
        create: [
          { sequence: 1, text: "Open the dust collection gate and confirm airflow.", safety: "Never run without dust collection." },
          { sequence: 2, text: "Check belt grit and condition. Replace torn or loaded belts." },
          { sequence: 3, text: "Start the belt, watch tracking oscillate for 30 seconds." },
          { sequence: 4, text: "Set thickness 1/64 in under part thickness for the first pass.", settings: [["First pass", "-1/64\""], ["Conveyor", "Medium"]] },
        ],
      },
    },
  });

  // ---- a TV display link
  await db.displayToken.create({ data: { companyId: cid, facilityId: fid, name: "Shop floor TV (demo)", token: "demo-shop-tv" } });

  console.log("Demo PINs: Sam Builder 1111, Jo Finisher 2222, Max Material 3333, Tess Tech 4444, Lee Lead 5555");
  void jo;
  void max;
  void p180;
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
