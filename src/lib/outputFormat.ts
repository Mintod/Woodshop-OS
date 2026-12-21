export type TrendFormat = "count" | "dollars" | "minutes";

/** Shared by the dashboard page (server) and the charts and forms (client). */
export function formatMeasure(v: number | null, f: TrendFormat) {
  if (v === null) return "–";
  const n = (maximumFractionDigits: number) => v.toLocaleString("en-US", { maximumFractionDigits });
  if (f === "dollars") return `$${n(v < 100 ? 2 : 0)}`;
  if (f === "minutes") return `${n(v < 100 ? 1 : 0)} min`;
  return n(1);
}
