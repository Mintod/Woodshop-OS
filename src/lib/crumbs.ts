import type { NavGroup } from "./nav";

export type Crumb = { label: string; href?: string };

/** Pages that sit under a menu page although their address doesn't say so. */
const PARENT: Record<string, string> = { "/import": "/inventory", "/stock": "/inventory", "/s": "/scan" };

const PAGES: Record<string, string> = {
  "/import": "Import",
  "/stock/take": "Take quantity",
  "/stock/count": "Count",
  "/stock/receive": "Receive",
  "/stock/adjust": "Adjust stock",
  "/stock/transfer": "Transfer",
  "/dashboard/enter": "Enter the day",
  "/quality/new": "Log a problem",
  "/quality/setup": "Setup",
  "/timer/setup": "Pieces and targets",
  "/kaizen/new": "New idea",
  "/people/new": "Add person",
};
const STEPS: Record<string, string> = { new: "New", edit: "Edit", design: "Design card", report: "Report an issue" };

/**
 * The trail from Home to this page. `name` is what the open record is called, for addresses
 * with an id in them. A section this person can't open is shown without a link.
 */
export function crumbsFor(path: string, groups: NavGroup[], name?: string): Crumb[] {
  const segs = path.split("/").filter(Boolean);
  if (segs.length === 0) return [];
  const root = `/${segs[0]}`;
  const section = groups.flatMap((g) => g.items).find((n) => n.href === (PARENT[root] ?? root));
  const trail: Crumb[] = [{ label: "Home", href: "/" }];
  if (section) trail.push({ label: section.label, href: section.href });
  for (let i = PARENT[root] ? 0 : 1; i < segs.length; i++) {
    const href = `/${segs.slice(0, i + 1).join("/")}`;
    const label = PAGES[href] ?? (i > 0 ? STEPS[segs[i]] ?? name : undefined);
    if (label) trail.push({ label, href });
  }
  const last = trail.length - 1;
  return last === 0 ? [] : trail.map((c, i) => (i === last ? { label: c.label } : c));
}
