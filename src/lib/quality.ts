import type { DbLike } from "./db";
import { num } from "./numbers";
import { facilitySettings } from "./settings";

export type QualityKind = "DEFECT" | "DOWNTIME";

/** Starting lists; each facility edits its own on the Quality setup page. */
export const DEFAULT_QUALITY_TYPES: Record<QualityKind, string[]> = {
  DEFECT: ["Wrong size", "Tear-out or chip", "Sanding marks", "Finish run or sag", "Dust in finish", "Color mismatch", "Glue or joint problem", "Dent or scratch", "Wrong or missing part"],
  DOWNTIME: ["Waiting on material", "Machine down", "Setup or changeover", "Waiting on information", "Waiting on finishing", "Rework"],
};

/** The facility's lists, filled with the starting ones the first time. */
export async function qualityTypes(db: DbLike, companyId: string, facilityId: string) {
  if ((await db.qualityType.count({ where: { facilityId } })) === 0) {
    const data = (Object.keys(DEFAULT_QUALITY_TYPES) as QualityKind[]).flatMap((kind) => DEFAULT_QUALITY_TYPES[kind].map((name) => ({ companyId, facilityId, kind, name })));
    await db.qualityType.createMany({ data, skipDuplicates: true });
  }
  return db.qualityType.findMany({ where: { facilityId, archivedAt: null }, orderBy: { name: "asc" } });
}

export type Problem = {
  typeId: string;
  name: string;
  kind: QualityKind;
  count: number;
  pieces: number;
  minutes: number;
  material: number;
  /** Labor plus material, when the shop has set an hourly cost */
  cost: number | null;
  /** Logged again after it was marked solved */
  cameBack: boolean;
};

type EntryLike = { typeId: string; pieces: number; minutesLost: number; materialCost: unknown; createdAt: Date; type: { name: string; kind: string } };

/**
 * Rank unsolved problems, worst first. With an hourly cost set, by dollars; otherwise by minutes
 * lost. Ties go to the one logged more often. Entries from before a problem was solved don't count.
 */
export function rankProblems(entries: EntryLike[], solvedAt: Map<string, Date>, hourlyCost: number | null): Problem[] {
  const by = new Map<string, Problem>();
  for (const e of entries) {
    const solved = solvedAt.get(e.typeId);
    if (solved && e.createdAt <= solved) continue;
    const p = by.get(e.typeId) ?? { typeId: e.typeId, name: e.type.name, kind: e.type.kind as QualityKind, count: 0, pieces: 0, minutes: 0, material: 0, cost: null, cameBack: !!solved };
    p.count += 1;
    p.pieces += e.type.kind === "DEFECT" ? e.pieces : 0;
    p.minutes += e.minutesLost;
    p.material += num(e.materialCost);
    by.set(e.typeId, p);
  }
  const list = [...by.values()];
  if (hourlyCost !== null) for (const p of list) p.cost = (p.minutes / 60) * hourlyCost + p.material;
  return list.sort((a, b) => (b.cost ?? b.minutes) - (a.cost ?? a.minutes) || b.count - a.count || a.name.localeCompare(b.name));
}

export async function problemsFor(db: DbLike, facilityId: string, days: number) {
  const since = new Date(Date.now() - days * 86400000);
  const [f, entries, fixes] = await Promise.all([
    db.facility.findUniqueOrThrow({ where: { id: facilityId } }),
    db.qualityEntry.findMany({ where: { facilityId, voidedAt: null, createdAt: { gte: since } }, include: { type: true }, orderBy: { createdAt: "desc" } }),
    db.qualityFix.findMany({ where: { facilityId }, orderBy: { solvedAt: "asc" } }),
  ]);
  const solvedAt = new Map(fixes.map((x) => [x.typeId, x.solvedAt])); // the latest fix wins
  const hourlyCost = facilitySettings(f.settings).qualityHourlyCost;
  return { problems: rankProblems(entries, solvedAt, hourlyCost), entries, hourlyCost };
}

export function fmtMinutes(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** "3 times · 2 h 10 min lost · $180", for a problem's line on any page. */
export function problemLine(p: Problem) {
  return [
    `${p.count} ${p.count === 1 ? "time" : "times"}`,
    p.minutes ? `${fmtMinutes(p.minutes)} lost` : null,
    p.cost !== null ? `$${Math.round(p.cost).toLocaleString("en-US")}` : p.material ? `$${Math.round(p.material).toLocaleString("en-US")} material` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
