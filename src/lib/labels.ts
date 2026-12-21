import type { QrType } from "@prisma/client";
import { db } from "./db";
import { fmtQty } from "./numbers";
import { ensureQr } from "./qr";

export type LabelData = { recordId: string; shortId: string; title: string; lines: string[]; band: string; color: string; big?: string };

const BLUE = "#1d4ed8";
const SLATE = "#334155";

/** Build printable label data for records of one type (QR-4, QR-5, KAN-9). Creates missing QR codes. */
export async function labelData(companyId: string, facilityId: string, type: QrType, ids: string[] | null, prefix?: string | null): Promise<LabelData[]> {
  const out: LabelData[] = [];
  const qr = async (recId: string, t: QrType, suffix?: string) => (await ensureQr(db, companyId, t, recId, suffix)).shortId;
  if (type === "BIN") {
    const bins = await db.kanbanBin.findMany({
      where: { ...(ids ? { id: { in: ids } } : {}), card: { facilityId, archivedAt: null, ...(prefix ? { location: { code: { startsWith: prefix } } } : {}) } },
      include: { card: { include: { item: { include: { defaultSupplier: true } }, location: true, bins: true } } },
      orderBy: [{ card: { location: { code: "asc" } } }, { label: "asc" }],
    });
    for (const b of bins) {
      const il = await db.itemLocation.findUnique({ where: { itemId_locationId: { itemId: b.card.itemId, locationId: b.card.locationId } } });
      out.push({
        recordId: b.id,
        shortId: await qr(b.id, "BIN"),
        title: b.card.item.name,
        band: "KANBAN · RAW / HARDWARE",
        color: BLUE,
        big: `BIN ${b.label}`,
        lines: [
          `${b.card.item.code} · ${b.card.location.code}`,
          `${fmtQty(b.card.binQty)} ${b.card.item.uom} per bin${il?.minQty ? ` · min ${fmtQty(il.minQty)}` : ""}`,
          `${b.card.item.defaultSupplier?.name ?? b.card.source.toLowerCase().replace("_", " ")}${b.card.item.leadTimeDays ? ` · ${b.card.item.leadTimeDays} d lead` : ""}`,
          "EMPTY? Scan → Bin empty. Use the other bin.",
        ],
      });
    }
  } else if (type === "LOC" || type === "RCK") {
    const locs = await db.location.findMany({
      where: { facilityId, archivedAt: null, ...(ids ? { id: { in: ids } } : {}), ...(prefix ? { code: { startsWith: prefix } } : {}) },
      include: { itemLocations: { include: { item: true } } },
      orderBy: { code: "asc" },
    });
    for (const l of locs)
      out.push({
        recordId: l.id,
        shortId: await qr(l.id, "LOC"),
        title: l.code,
        band: `LOCATION · ${l.type}`,
        color: BLUE,
        lines: [l.name !== l.code ? l.name : "", l.itemLocations.slice(0, 2).map((x) => x.item.name).join(", ")].filter(Boolean),
      });
  } else if (type === "MCH") {
    const ms = await db.machine.findMany({ where: { facilityId, archivedAt: null, ...(ids ? { id: { in: ids } } : {}) }, include: { department: true }, orderBy: { name: "asc" } });
    for (const m of ms)
      out.push({
        recordId: m.id,
        shortId: await qr(m.id, "MCH", m.code),
        title: m.name,
        band: "MACHINE",
        color: SLATE,
        lines: [[m.make, m.model].filter(Boolean).join(" "), m.department?.name ?? "", "Scan for SOPs, setups, report issue"].filter(Boolean),
      });
  } else if (type === "SOP") {
    const sops = await db.sop.findMany({
      where: { companyId, archivedAt: null, OR: [{ facilityId }, { facilityId: null }], ...(ids ? { id: { in: ids } } : { versions: { some: { status: "PUBLISHED" } } }) },
      include: { machines: { include: { machine: true } } },
      orderBy: { title: "asc" },
    });
    for (const s of sops)
      out.push({
        recordId: s.id,
        shortId: await qr(s.id, "SOP"),
        title: s.title,
        band: `SOP · ${s.type}`,
        color: SLATE,
        lines: [s.machines.map((m) => m.machine.name).join(", "), "Scan for the current steps"].filter(Boolean),
      });
  } else if (type === "ITM") {
    const items = await db.item.findMany({ where: { companyId, archivedAt: null, ...(ids ? { id: { in: ids } } : {}) }, orderBy: { name: "asc" } });
    for (const i of items) out.push({ recordId: i.id, shortId: await qr(i.id, "ITM"), title: i.name, band: `ITEM · ${i.category}`, color: BLUE, lines: [i.code, i.uom] });
  } else if (type === "WC") {
    const wcs = await db.workCenter.findMany({ where: { facilityId, archivedAt: null, ...(ids ? { id: { in: ids } } : {}) }, include: { department: true }, orderBy: { name: "asc" } });
    for (const w of wcs) out.push({ recordId: w.id, shortId: await qr(w.id, "WC", w.code), title: w.name, band: "WORK CENTER", color: SLATE, lines: [w.department?.name ?? "", w.type.toLowerCase()].filter(Boolean) });
  } else if (type === "EMP") {
    const users = await db.user.findMany({ where: { companyId, active: true, memberships: { some: { facilityId } }, ...(ids ? { id: { in: ids } } : {}) }, orderBy: { name: "asc" } });
    for (const u of users) out.push({ recordId: u.id, shortId: await qr(u.id, "EMP"), title: u.name, band: "EMPLOYEE BADGE", color: SLATE, lines: ["Scan to sign in on a shop tablet"] });
  }
  return out;
}
