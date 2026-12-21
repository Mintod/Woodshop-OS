import { z } from "zod";

/**
 * Free-text labels (shelves, tool spots, racks…) that aren't tied to a record and carry no QR.
 * The sheet being worked on lives in this browser's localStorage: the maker writes it and the
 * print page reads it. Shared by both, so no server imports here.
 */

export type StockLayout = { label: string; w: number; h: number; cols: number; rows: number; top: number; left: number; colGap: number; rowGap: number; page: { w: number; h: number } };

const LETTER = { w: 8.5, h: 11 };

export const LABEL_STOCKS = {
  "5163": { label: "2 × 4 in · Avery 5163 (10 per sheet)", w: 4, h: 2, cols: 2, rows: 5, top: 0.5, left: 0.156, colGap: 0.1875, rowGap: 0, page: LETTER },
  "5161": { label: "1 × 4 in · Avery 5161 (20 per sheet)", w: 4, h: 1, cols: 2, rows: 10, top: 0.5, left: 0.156, colGap: 0.1875, rowGap: 0, page: LETTER },
  "5160": { label: "1 × 2⅝ in · Avery 5160 (30 per sheet)", w: 2.625, h: 1, cols: 3, rows: 10, top: 0.5, left: 0.1875, colGap: 0.125, rowGap: 0, page: LETTER },
  "5164": { label: "3⅓ × 4 in · Avery 5164 (6 per sheet)", w: 4, h: 10 / 3, cols: 2, rows: 3, top: 0.5, left: 0.156, colGap: 0.1875, rowGap: 0, page: LETTER },
  sign: { label: "5 × 8 in sign · plain paper (2 per sheet)", w: 8, h: 5, cols: 1, rows: 2, top: 0.375, left: 0.25, colGap: 0, rowGap: 0.25, page: LETTER },
  thermal: { label: "4 × 6 in · thermal label printer", w: 4, h: 6, cols: 1, rows: 1, top: 0, left: 0, colGap: 0, rowGap: 0, page: { w: 4, h: 6 } },
} as const satisfies Record<string, StockLayout>;
export type LabelStock = keyof typeof LABEL_STOCKS;

export const ARROWS = { none: "None", left: "←", right: "→", up: "↑", down: "↓" } as const;
export type Arrow = keyof typeof ARROWS;

export const MAX_LABELS = 300;

export const customLabelSchema = z.object({
  main: z.string().max(120),
  detail: z.string().max(200),
  band: z.string().max(60), // blank = no wording in the strip
  look: z.enum(["band", "solid", "plain"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  arrow: z.enum(Object.keys(ARROWS) as [Arrow, ...Arrow[]]),
  size: z.enum(["L", "M", "S"]),
  copies: z.number().int().min(1).max(100),
});
export type CustomLabel = z.infer<typeof customLabelSchema>;

export const labelSheetSchema = z.object({
  stock: z.enum(Object.keys(LABEL_STOCKS) as [LabelStock, ...LabelStock[]]),
  skip: z.number().int().min(0).max(29),
  cutLines: z.boolean(),
  labels: z.array(customLabelSchema).min(1).max(MAX_LABELS),
});
export type LabelSheet = z.infer<typeof labelSheetSchema>;

export const BLANK_LABEL: CustomLabel = { main: "", detail: "", band: "", look: "band", color: "#1d4ed8", arrow: "none", size: "L", copies: 1 };
export const NEW_SHEET: LabelSheet = { stock: "5163", skip: 0, cutLines: false, labels: [BLANK_LABEL] };

/** Looks to start from. They set the style and strip wording and leave what you typed alone. */
export const LABEL_PRESETS: { name: string; style: Pick<CustomLabel, "band" | "look" | "color"> }[] = [
  { name: "Shelf", style: { band: "SHELF", look: "band", color: "#1d4ed8" } },
  { name: "Hardware bin", style: { band: "HARDWARE", look: "band", color: "#1d4ed8" } },
  { name: "Tool spot", style: { band: "TOOL HOME · RETURN HERE", look: "band", color: "#334155" } },
  { name: "Work in progress", style: { band: "WIP", look: "band", color: "#eab308" } },
  { name: "Ready to ship", style: { band: "READY TO SHIP", look: "band", color: "#16a34a" } },
  { name: "Hold / rework", style: { band: "", look: "solid", color: "#dc2626" } },
  { name: "Plain", style: { band: "", look: "plain", color: "#334155" } },
];

const STORE_KEY = "sos-label-sheet";

/** The saved sheet, or null when there is none or it's unreadable. */
export function parseSheet(raw: string | null): LabelSheet | null {
  if (!raw) return null;
  try {
    const r = labelSheetSchema.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export function loadSheet(): LabelSheet | null {
  try {
    return parseSheet(localStorage.getItem(STORE_KEY));
  } catch {
    return null; // storage blocked
  }
}

export function storeSheet(s: LabelSheet): boolean {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export const isBlank = (l: CustomLabel) => !l.main.trim() && !l.detail.trim();

/** Skipped spots on the first sheet; a stock with fewer spots can't skip a whole sheet. */
export const usableSkip = (s: Pick<LabelSheet, "stock" | "skip">) => Math.min(s.skip, LABEL_STOCKS[s.stock].cols * LABEL_STOCKS[s.stock].rows - 1);

/** Split a sheet into pages of label spots. null = a spot left empty. Blank labels don't print. */
export function sheetPages(s: LabelSheet): (CustomLabel | null)[][] {
  const { cols, rows } = LABEL_STOCKS[s.stock];
  const printed = s.labels.filter((l) => !isBlank(l)).flatMap((l) => Array<CustomLabel>(l.copies).fill(l)).slice(0, MAX_LABELS);
  if (!printed.length) return [];
  const spots = [...Array<null>(usableSkip(s)).fill(null), ...printed];
  const pages: (CustomLabel | null)[][] = [];
  for (let i = 0; i < spots.length; i += cols * rows) pages.push(spots.slice(i, i + cols * rows));
  return pages;
}

/** "1".."6", "01".."12" or "A".."F" as a list. null when the ends don't make a run. */
export function runOf(from: string, to: string): string[] | null {
  const a = from.trim();
  const b = to.trim();
  let out: string[];
  if (/^\d{1,5}$/.test(a) && /^\d{1,5}$/.test(b)) {
    const width = a.startsWith("0") ? a.length : 0;
    const count = Number(b) - Number(a) + 1;
    if (count < 1 || count > MAX_LABELS) return null;
    out = Array.from({ length: count }, (_, i) => String(Number(a) + i).padStart(width, "0"));
  } else if (/^[A-Z]$/.test(a) && /^[A-Z]$/.test(b)) {
    const count = b.charCodeAt(0) - a.charCodeAt(0) + 1;
    if (count < 1) return null;
    out = Array.from({ length: count }, (_, i) => String.fromCharCode(a.charCodeAt(0) + i));
  } else return null;
  return out;
}
