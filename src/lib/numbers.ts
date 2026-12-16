import type { DbLike } from "./db";

/** Simple per-key counter for human-readable numbers (ticket #, etc.). */
export async function nextNumber(tx: DbLike, key: string) {
  const row = await tx.counter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return row.value;
}

export function num(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return v;
  return Number(String(v));
}

export function fmtQty(v: unknown) {
  const n = num(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}
