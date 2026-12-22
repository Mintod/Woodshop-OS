import type { SessionUser } from "./auth";
import { UNSET_LOCATION_CODE } from "./cardDesign";
import type { DbLike } from "./db";
import { num } from "./numbers";
import { outputDays, shopToday } from "./output";
import type { Permission } from "./permissions";
import { qrFor } from "./qr";
import { problemsFor } from "./quality";
import { standardStats } from "./timer";
import { trainingData } from "./training";
import { LEVELS } from "./trainingLevels";
import type { Cell, Sheet } from "./xlsx";

/**
 * What can be downloaded as an Excel file and who may do it. Files leave the app, so on top of
 * being able to open the page this takes a lead or office role ("dashboard.view").
 */
export const EXPORTS = {
  dashboard: ["dashboard.view"],
  kanban: ["dashboard.view", "inventory.view"],
  inventory: ["dashboard.view", "inventory.view"],
  quality: ["dashboard.view", "quality.log"],
  training: ["dashboard.view", "training.view"],
  timer: ["timer.manage"],
} satisfies Record<string, Permission[]>;
export type ExportKind = keyof typeof EXPORTS;

export const isExport = (k: string): k is ExportKind => Object.hasOwn(EXPORTS, k);
export const canExport = (perms: Set<Permission>, kind: ExportKind) => EXPORTS[kind].every((p) => perms.has(p));

const round = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);
const orNull = (v: unknown) => (v === null || v === undefined ? null : num(v));
const words = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

/** A moment on the shop's clock, for a cell. */
export function shopTime(at: Date, timeZone: string): { t: string } {
  const day = shopToday(timeZone, at);
  const time = (tz: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  try {
    return { t: `${day}T${time(timeZone)}` };
  } catch {
    return { t: `${day}T${time("America/New_York")}` };
  }
}

type Ctx = { db: DbLike; user: Pick<SessionUser, "companyId" | "facilityId" | "perms">; days: number; timeZone: string };

const BUILD: Record<ExportKind, (c: Ctx) => Promise<Sheet[]>> = {
  async dashboard({ db, user, days, timeZone }) {
    const rows = await outputDays(db, user.facilityId, shopToday(timeZone), days);
    return [
      {
        name: "Daily numbers",
        columns: [["Date", 12], ["Pieces", 10], ["Target pieces", 14], ["People", 10], ["Labor hours", 12], ["Dollar value", 14], ["$ per labor hour", 16], ["Target $ per hour", 17], ["Minutes per piece", 17], ["Target minutes per piece", 24], ["Note", 40]],
        rows: rows.map((r) => [{ d: r.date }, r.pieces, r.targets.pieces, r.people, r.hours, r.dollars, round(r.dollarsPerHour), r.targets.dollarsPerHour, round(r.minutesPerPiece), r.targets.minutesPerPiece, r.note]),
      },
    ];
  },

  async kanban({ db, user, timeZone }) {
    const [cards, open, locs] = await Promise.all([
      db.kanbanCard.findMany({
        where: { facilityId: user.facilityId, archivedAt: null },
        include: { item: { include: { defaultSupplier: true } }, location: true, bins: { orderBy: { label: "asc" } }, sop: { select: { title: true } } },
        orderBy: { item: { name: "asc" } },
      }),
      db.replenishmentRequest.findMany({
        where: { facilityId: user.facilityId, status: { in: ["SIGNALED", "PICKING", "ORDERED", "RECEIVED"] } },
        include: { item: { include: { defaultSupplier: true } }, kanbanBin: true },
        orderBy: [{ urgent: "desc" }, { createdAt: "asc" }],
      }),
      db.location.findMany({ where: { facilityId: user.facilityId }, select: { id: true, code: true } }),
    ]);
    const code = await qrFor(db, "KanbanBin", cards.flatMap((c) => c.bins.map((b) => b.id)));
    const loc = new Map(locs.map((l) => [l.id, l.code === UNSET_LOCATION_CODE ? null : l.code]));
    return [
      {
        name: "Kanban cards",
        columns: [["Item", 34], ["Item code", 16], ["Location", 14], ["Where it is", 30], ["Qty per bin", 12], ["Unit", 8], ["Refilled from", 14], ["Supplier", 22], ["Supplier part #", 18], ["Lead time (days)", 16], ["Bins", 8], ["Empty bins", 11], ["Bin codes", 24], ["SOP", 30], ["Notes", 34]],
        rows: cards.map((c) => [
          c.item.name, c.item.code, loc.get(c.locationId), c.locationNote, num(c.binQty), c.item.uom, words(c.source), c.item.defaultSupplier?.name, c.item.supplierSku, c.item.leadTimeDays,
          c.bins.length, c.bins.filter((b) => b.status === "SIGNALED").length, c.bins.map((b) => code.get(b.id)).filter(Boolean).join(", "), c.sop?.title, c.notes,
        ]),
      },
      {
        name: "Waiting for refill",
        columns: [["Item", 34], ["Item code", 16], ["Location", 14], ["Bin", 8], ["Qty", 10], ["Unit", 8], ["Status", 12], ["All bins empty", 14], ["Asked", 18], ["Supplier", 22]],
        rows: open.map((r) => [r.item.name, r.item.code, loc.get(r.locationId), r.kanbanBin?.label, num(r.qty), r.item.uom, words(r.status), r.urgent ? "Yes" : "No", shopTime(r.createdAt, timeZone), r.item.defaultSupplier?.name]),
      },
    ];
  },

  async inventory({ db, user }) {
    const here = { where: { facilityId: user.facilityId }, include: { location: true } } as const;
    const items = await db.item.findMany({
      where: { companyId: user.companyId, archivedAt: null },
      include: { balances: here, locations: here, defaultSupplier: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    });
    // One row per item and shelf; an item with no shelf here still gets a row.
    const rows = items.flatMap((i): Cell[][] => {
      const codes = new Map([...i.locations, ...i.balances].map((x) => [x.locationId, x.location.code]));
      const cost = orNull(i.unitCost);
      const line = (id: string | null): Cell[] => {
        const l = i.locations.find((x) => x.locationId === id);
        const onHand = num(i.balances.find((x) => x.locationId === id)?.onHand);
        const code = id ? codes.get(id) : null;
        return [i.code, i.name, i.category, code === UNSET_LOCATION_CODE ? null : code, onHand, i.uom, orNull(l?.minQty), orNull(l?.maxQty), orNull(l?.reorderQty), cost, cost === null ? null : round(onHand * cost), i.defaultSupplier?.name, i.supplierSku, i.leadTimeDays, i.notes];
      };
      return codes.size ? [...codes.keys()].map(line) : [line(null)];
    });
    return [
      {
        name: "Inventory",
        columns: [["Code", 16], ["Item", 34], ["Category", 18], ["Location", 14], ["On hand", 10], ["Unit", 8], ["Min", 8], ["Max", 8], ["Reorder qty", 12], ["Unit cost", 10], ["Value on hand", 14], ["Supplier", 22], ["Supplier part #", 18], ["Lead time (days)", 16], ["Notes", 34]],
        rows,
      },
    ];
  },

  async quality({ db, user, days, timeZone }) {
    const [{ problems, entries }, depts] = await Promise.all([problemsFor(db, user.facilityId, days), db.department.findMany({ where: { facilityId: user.facilityId } })]);
    const dept = new Map(depts.map((d) => [d.id, d.name]));
    // Same rule as the page: only leads and up see who logged an entry.
    const names = user.perms.has("quality.manage") ? new Map((await db.user.findMany({ where: { id: { in: entries.map((e) => e.loggedById).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name])) : null;
    const kind = (k: string) => (k === "DEFECT" ? "Defect" : "Lost time");
    return [
      {
        name: "Open problems",
        columns: [["Rank", 8], ["Problem", 30], ["Kind", 12], ["Times", 8], ["Pieces", 8], ["Minutes lost", 13], ["Material $", 12], ["Total cost $", 13], ["Came back after a fix", 21]],
        rows: problems.map((p, i) => [i + 1, p.name, kind(p.kind), p.count, p.pieces || null, p.minutes, round(p.material), round(p.cost), p.cameBack ? "Yes" : "No"]),
      },
      {
        name: "Log",
        columns: [["Logged", 18], ["Problem", 30], ["Kind", 12], ["Pieces", 8], ["Minutes lost", 13], ["Material $", 12], ["Found in", 18], ["Started in", 18], ["Job", 14], ["Note", 44], ...(names ? [["Logged by", 20] as [string, number]] : [])],
        rows: entries.map((e) => [
          shopTime(e.createdAt, timeZone), e.type.name, kind(e.type.kind), e.type.kind === "DEFECT" ? e.pieces : null, e.minutesLost, orNull(e.materialCost), dept.get(e.foundInId ?? ""), dept.get(e.originId ?? ""), e.jobRef, e.note,
          ...(names ? [names.get(e.loggedById ?? "")] : []),
        ]),
      },
    ];
  },

  async training({ db, user }) {
    const { skills, people } = await trainingData(db, user.facilityId);
    return [
      {
        name: "Training matrix",
        columns: [["Skill", 32], ["People needed", 14], ["Can do it alone", 15], ...people.map((p): [string, number] => [p.name, 16])],
        rows: skills.map((s) => [s.name, s.requiredPeople, s.able.length, ...people.map((p) => s.levels.get(p.id)?.level ?? 0)]),
      },
      { name: "What the levels mean", columns: [["Level", 8], ["Meaning", 24]], rows: LEVELS.map((l) => [l.level, l.label]) },
      {
        name: "Wants to learn",
        columns: [["Person", 24], ["Skill", 32]],
        rows: skills.flatMap((s) => people.filter((p) => s.levels.get(p.id)?.wantsToLearn).map((p) => [p.name, s.name])),
      },
    ];
  },

  /** No names here either: times are kept per piece or stage, never per person (VIS-4). */
  async timer({ db, user, days, timeZone }) {
    const [stats, runs] = await Promise.all([
      standardStats(db, user.facilityId, days),
      db.timerRun.findMany({ where: { facilityId: user.facilityId, cancelledAt: null, finishedAt: { gte: new Date(Date.now() - days * 86400000) } }, include: { standard: true }, orderBy: { finishedAt: "desc" } }),
    ]);
    return [
      {
        name: "Averages",
        columns: [["Piece or stage", 34], ["Target minutes each", 19], ["Average minutes each", 20], ["Jobs timed", 11], ["Pieces", 9], ["% on target", 12]],
        rows: stats.map((s) => [s.name, s.targetMinutes, round(s.averageMinutes), s.runs, s.pieces, s.onTarget === null ? null : Math.round(s.onTarget * 100)]),
      },
      {
        name: "Jobs",
        columns: [["Finished", 18], ["Piece or stage", 34], ["Job", 14], ["Pieces", 9], ["Minutes worked", 15], ["Target minutes", 15]],
        rows: runs.map((r) => [shopTime(r.finishedAt!, timeZone), r.standard.name, r.jobRef, r.pieces, r.workedMinutes, r.targetMinutes]),
      },
    ];
  },
};

const DAYS = [7, 14, 30, 90];

export async function exportSheets(db: DbLike, user: Ctx["user"], kind: ExportKind, days: number) {
  const { timeZone } = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  const sheets = await BUILD[kind]({ db, user, timeZone, days: DAYS.includes(days) ? days : kind === "timer" ? 90 : 30 });
  return { sheets, fileName: `shop-os-${kind}-${shopToday(timeZone)}.xlsx` };
}
