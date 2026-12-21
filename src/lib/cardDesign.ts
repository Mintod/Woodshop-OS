import { z } from "zod";

/**
 * Kanban card designer (KAN-9). A design says how a printed card looks: size, color band,
 * photo, which fields show, QR size and the instruction line. Each card can have its own
 * design; cards without one use the company default (Company.settings.kanbanCardDesign).
 * Shared by the server (print sheet) and the browser (live preview), so no server imports here.
 */

export const CARD_SIZES = {
  "3x5": { w: 5, h: 3, label: "3 × 5 in index card" },
  "4x6": { w: 6, h: 4, label: "4 × 6 in card or thermal label" },
  "2x4": { w: 4, h: 2, label: "2 × 4 in label (Avery 5163)" },
  "5x8": { w: 8.5, h: 5.5, label: "5½ × 8½ in half sheet" },
} as const;
export type CardSize = keyof typeof CARD_SIZES;

export const CARD_FIELDS = {
  code: "Item code",
  part: "Part # / SKU",
  location: "Location",
  binQty: "Qty per bin",
  reorderQty: "Reorder qty",
  supplier: "Supplier",
  leadTime: "Lead time",
  unitCost: "Unit cost",
  notes: "Card notes",
} as const;
export type CardField = keyof typeof CARD_FIELDS;

/** Color presets follow the shop color code used on the printed template pack. */
export const CARD_COLORS = [
  { hex: "#1d4ed8", name: "Blue · raw / hardware" },
  { hex: "#eab308", name: "Yellow · WIP" },
  { hex: "#16a34a", name: "Green · ready to ship" },
  { hex: "#dc2626", name: "Red · hold / rework" },
  { hex: "#ea580c", name: "Orange · finishing" },
  { hex: "#7c3aed", name: "Purple · consumables" },
  { hex: "#334155", name: "Slate · general" },
] as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const text = (max: number) => z.string().max(max);

export const cardDesignSchema = z.object({
  size: z.enum(Object.keys(CARD_SIZES) as [CardSize, ...CardSize[]]),
  orientation: z.enum(["landscape", "portrait"]),
  color: hex,
  bandText: text(60),
  title: text(80), // blank = item name
  subtitle: text(120), // blank = none
  photo: z.enum(["item", "custom", "none"]),
  photoId: z.string().max(64).nullable(),
  qrSize: z.enum(["S", "M", "L"]),
  showBinLetter: z.boolean(),
  fields: z.array(z.enum(Object.keys(CARD_FIELDS) as [CardField, ...CardField[]])).max(9),
  instructions: text(200),
  extra: text(120), // free text line, e.g. "Ask Mike before ordering"
  perBin: z.boolean(), // print one card for each bin (each with its own QR)
});
export type CardDesign = z.infer<typeof cardDesignSchema>;

export const DEFAULT_DESIGN: CardDesign = {
  size: "3x5",
  orientation: "landscape",
  color: "#1d4ed8",
  bandText: "KANBAN · REORDER CARD",
  title: "",
  subtitle: "",
  photo: "item",
  photoId: null,
  qrSize: "M",
  showBinLetter: true,
  fields: ["part", "location", "binQty", "reorderQty", "supplier", "leadTime"],
  instructions: "BIN EMPTY? Scan the QR and tap Bin empty: reorder. Start using the other bin.",
  extra: "",
  perBin: true,
};

/** Merge stored JSON over a base design, dropping anything invalid (old or hand-edited data never breaks printing). */
export function readDesign(raw: unknown, base: CardDesign = DEFAULT_DESIGN): CardDesign {
  if (!raw || typeof raw !== "object") return { ...base };
  const out: Record<string, unknown> = { ...base };
  const shape = cardDesignSchema.shape as Record<string, z.ZodType>;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k in shape && shape[k].safeParse(v).success) out[k] = v;
  }
  return out as CardDesign;
}

export function companyDefaultDesign(companySettings: unknown): CardDesign {
  const s = (companySettings && typeof companySettings === "object" ? companySettings : {}) as { kanbanCardDesign?: unknown };
  return readDesign(s.kanbanCardDesign);
}

/** Card size in inches after orientation. */
export function cardInches(d: Pick<CardDesign, "size" | "orientation">) {
  const { w, h } = CARD_SIZES[d.size];
  return d.orientation === "portrait" ? { w: h, h: w } : { w, h };
}

/** White or near-black text, whichever reads better on the band color. */
export function inkOn(color: string) {
  const n = parseInt(color.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? "#111111" : "#ffffff";
}

/** Everything the card face shows, already formatted. */
export type CardFaceData = {
  itemName: string;
  values: Partial<Record<CardField, string>>;
  binLabel: string | null; // "A"
  binCount: number;
  shortId: string; // BIN-7KQ2M
  qrSvg: string;
  itemPhotoId: string | null;
};

/** How many cards a design prints for a kanban card with these bins. */
export function binsToPrint<T>(d: Pick<CardDesign, "perBin">, bins: T[]): T[] {
  return d.perBin ? bins : bins.slice(0, 1);
}

export type SheetLayout = { cols: number; rows: number; top: number; left: number; colGap: number; rowGap: number; rotate: boolean; cellW: number; cellH: number; cutLines: boolean };

/**
 * Where cards sit on a US Letter sheet. Cards turn sideways when more fit that way
 * (3 × 5 cards: 4 per sheet instead of 3). 2 × 4 cards line up with Avery 5163 labels.
 */
export function sheetLayout(d: Pick<CardDesign, "size" | "orientation">): SheetLayout {
  const { w, h } = cardInches(d);
  if (d.size === "2x4" && d.orientation === "landscape")
    return { cols: 2, rows: 5, top: 0.5, left: 0.156, colGap: 0.1875, rowGap: 0, rotate: false, cellW: 4, cellH: 2, cutLines: false };
  const margin = d.size === "5x8" ? 0 : 0.2;
  const gap = d.size === "5x8" ? 0 : 0.1;
  const fit = (cw: number, ch: number) => {
    const cols = Math.max(1, Math.floor((8.5 - 2 * margin + gap + 1e-6) / (cw + gap)));
    const rows = Math.max(1, Math.floor((11 - 2 * margin + gap + 1e-6) / (ch + gap)));
    return { cols, rows, n: cols * rows };
  };
  const a = fit(w, h);
  const b = fit(h, w);
  const rotate = b.n > a.n;
  const { cols, rows } = rotate ? b : a;
  const cellW = rotate ? h : w;
  const cellH = rotate ? w : h;
  // Center the block of cards on the sheet.
  const left = Math.max(0, (8.5 - cols * cellW - (cols - 1) * gap) / 2);
  const top = Math.max(0, (11 - rows * cellH - (rows - 1) * gap) / 2);
  return { cols, rows, top, left, colGap: gap, rowGap: gap, rotate, cellW, cellH, cutLines: true };
}

/** Code used for kanban cards whose shelf spot isn't decided yet. */
export const UNSET_LOCATION_CODE = "TBD";

/** What a card's Location field shows: the typed "where it is" if any, else the location code. */
export function locationText(code: string, note: string | null | undefined) {
  if (note && note.trim()) return note.trim();
  return code === UNSET_LOCATION_CODE ? "Not set yet" : code;
}
