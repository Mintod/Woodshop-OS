import type { Permission } from "./permissions";

export type NavEntry = { href: string; label: string; icon: string; sub: string; perm?: Permission };
export type NavGroup = { key: "main" | "shop" | "admin"; title: string; items: NavEntry[] };

/**
 * Every page, grouped the way the home screen and the ☰ menu show it: main tools first,
 * then day-to-day shop pages, then admin. Add a new page here and it appears in both.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: "main",
    title: "Main tools",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "📊", sub: "Today against target", perm: "dashboard.view" },
      { href: "/kanban", label: "Kanban", icon: "🗂️", sub: "Refill board and reorder cards", perm: "inventory.view" },
      { href: "/sops", label: "SOPs", icon: "📘", sub: "Setups, procedures, safety", perm: "sop.view" },
      { href: "/andon", label: "Andon", icon: "🚨", sub: "Open calls and responses" },
      { href: "/timer", label: "Timer", icon: "⏱️", sub: "Time against target", perm: "timer.use" },
      { href: "/quality", label: "Quality", icon: "🔍", sub: "Top 3 problems, log a defect", perm: "quality.log" },
      { href: "/training", label: "Training", icon: "🎓", sub: "Who can do what", perm: "training.view" },
    ],
  },
  {
    key: "shop",
    title: "Shop",
    items: [
      { href: "/scan", label: "Scan", icon: "📷", sub: "Bin, machine, location, badge" },
      { href: "/tasks", label: "My tasks", icon: "✅", sub: "Assigned to you or your team" },
      { href: "/inventory", label: "Inventory", icon: "📦", sub: "Items, suppliers, stock", perm: "inventory.view" },
      { href: "/locations", label: "Locations", icon: "📍", sub: "Racks, shelves, bins", perm: "inventory.view" },
      { href: "/machines", label: "Machines", icon: "⚙️", sub: "Status, report an issue" },
      { href: "/maintenance", label: "Maintenance", icon: "🔧", sub: "Repair tickets", perm: "maintenance.report" },
      { href: "/kaizen", label: "Improvement ideas", icon: "💡", sub: "Ideas and where they stand" },
    ],
  },
  {
    key: "admin",
    title: "Admin",
    items: [
      { href: "/labels", label: "Labels", icon: "🏷️", sub: "Make shelf labels, print QR labels", perm: "labels.print" },
      { href: "/people", label: "People", icon: "👥", sub: "PINs, roles, badges", perm: "people.edit" },
      { href: "/settings", label: "Settings", icon: "🛠️", sub: "Facility, routing, TVs", perm: "settings.edit" },
      { href: "/audit", label: "Audit log", icon: "📜", sub: "Who changed what", perm: "audit.view" },
    ],
  },
];

/** The groups this person may open; empty groups are dropped. */
export function navFor(perms: Set<Permission>): NavGroup[] {
  return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => !n.perm || perms.has(n.perm)) })).filter((g) => g.items.length > 0);
}
