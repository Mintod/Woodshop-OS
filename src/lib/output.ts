import { z } from "zod";
import type { DbLike } from "./db";
import { num } from "./numbers";
import { facilitySettings, type OutputTargets } from "./settings";

/** Daily production numbers: what a lead enters, and the three measures built from it. */
export type OutputDay = {
  date: string; // YYYY-MM-DD
  pieces: number;
  people: number;
  hours: number;
  dollars: number | null;
  dollarsPerHour: number | null;
  minutesPerPiece: number | null;
  note: string | null;
  targets: OutputTargets;
};

export const dollarsPerHour = (dollars: number | null, hours: number) => (dollars === null || hours <= 0 ? null : dollars / hours);
export const minutesPerPiece = (hours: number, pieces: number) => (pieces <= 0 || hours <= 0 ? null : (hours * 60) / pieces);

/** Today's date on the shop's own clock, not the server's. */
export function shopToday(timeZone: string, now = new Date()): string {
  const parts = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try {
    return parts(timeZone);
  } catch {
    return parts("America/New_York"); // a mistyped time zone in Settings must not break the page
  }
}

export function isDay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v ?? null);
const required = (label: string) => z.preprocess(blankToNull, z.coerce.number({ error: `Enter ${label}` }).nullable()).refine((v) => v !== null, `Enter ${label}`).transform((v) => v as number);

export const outputInput = z.object({
  date: z.string().refine(isDay, "Pick a date"),
  pieces: required("the number of pieces").pipe(z.number().int("Pieces must be a whole number").min(0).max(100000)),
  people: required("the number of people").pipe(z.number().int("People must be a whole number").min(1, "Enter at least 1 person").max(10000)),
  hours: required("the total labor hours").pipe(z.number().positive("Hours must be more than 0").max(100000)),
  dollars: z.preprocess(blankToNull, z.coerce.number().min(0).max(1e9).nullable()),
  note: z.preprocess(blankToNull, z.string().trim().max(500).nullable()),
});
export type OutputInput = z.infer<typeof outputInput>;

const target = z.preprocess(blankToNull, z.coerce.number().positive("Targets must be more than 0, or blank").max(999999).nullable());
export const targetsInput = z.object({ pieces: target, dollarsPerHour: target, minutesPerPiece: target });

type Who = { id: string; companyId: string; facilityId: string };

/** Save a day's numbers. A correction keeps the targets that applied on that day. */
export async function saveOutput(db: DbLike, user: Who, input: OutputInput) {
  const f = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  if (input.date > shopToday(f.timeZone)) throw new Error("That date is in the future");
  const t = facilitySettings(f.settings).outputTargets;
  const { date: day, ...numbers } = input;
  const date = toDate(day);
  return db.dailyOutput.upsert({
    where: { facilityId_date: { facilityId: user.facilityId, date } },
    create: {
      ...numbers,
      date,
      companyId: user.companyId,
      facilityId: user.facilityId,
      enteredById: user.id,
      targetPieces: t.pieces,
      targetDollarsPerHour: t.dollarsPerHour,
      targetMinutesPerPiece: t.minutesPerPiece,
    },
    update: { ...numbers, enteredById: user.id },
  });
}

/** Save targets for today onward. Earlier days keep the targets they had. */
export async function saveTargets(db: DbLike, user: Who, t: OutputTargets) {
  const f = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  await db.facility.update({ where: { id: f.id }, data: { settings: { ...facilitySettings(f.settings), outputTargets: t } } });
  await db.dailyOutput.updateMany({
    where: { facilityId: f.id, date: { gte: toDate(shopToday(f.timeZone)) } },
    data: { targetPieces: t.pieces, targetDollarsPerHour: t.dollarsPerHour, targetMinutesPerPiece: t.minutesPerPiece },
  });
}

const orNull = (v: unknown) => (v === null || v === undefined ? null : num(v));

/** Entered days, oldest first, over the last `days` calendar days up to `today`. */
export async function outputDays(db: DbLike, facilityId: string, today: string, days: number): Promise<OutputDay[]> {
  const to = toDate(today);
  const from = new Date(to.getTime() - (days - 1) * 86400000);
  const rows = await db.dailyOutput.findMany({ where: { facilityId, date: { gte: from, lte: to } }, orderBy: { date: "asc" } });
  return rows.map((r) => {
    const hours = num(r.hours);
    const dollars = orNull(r.dollars);
    return {
      date: r.date.toISOString().slice(0, 10),
      pieces: r.pieces,
      people: r.people,
      hours,
      dollars,
      dollarsPerHour: dollarsPerHour(dollars, hours),
      minutesPerPiece: minutesPerPiece(hours, r.pieces),
      note: r.note,
      targets: { pieces: orNull(r.targetPieces), dollarsPerHour: orNull(r.targetDollarsPerHour), minutesPerPiece: orNull(r.targetMinutesPerPiece) },
    };
  });
}
