import type { Role } from "@prisma/client";

/**
 * Phase 1 permission set, seeded from the matrix in section 2.2.
 * Scope (company / facility / department) is checked by `hasRole` in auth.ts.
 */
export type Permission =
  | "scan"
  | "kanban.signal"
  | "kanban.restock"
  | "kanban.edit"
  | "inventory.view"
  | "inventory.take"
  | "inventory.adjust"
  | "inventory.edit"
  | "locations.edit"
  | "machines.edit"
  | "maintenance.report"
  | "maintenance.work"
  | "sop.view"
  | "sop.edit"
  | "sop.publish"
  | "andon.raise"
  | "andon.respond"
  | "kaizen.submit"
  | "kaizen.review"
  | "labels.print"
  | "people.edit"
  | "settings.edit"
  | "audit.view"
  | "dashboard.view"
  | "output.enter"
  | "quality.log"
  | "quality.manage"
  | "training.view"
  | "training.manage"
  | "timer.use"
  | "timer.manage";

const FLOOR: Permission[] = [
  "scan",
  "kanban.signal",
  "inventory.view",
  "inventory.take",
  "maintenance.report",
  "sop.view",
  "andon.raise",
  "kaizen.submit",
  "quality.log",
  "training.view",
  "timer.use",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  BUILDER: FLOOR,
  FINISHER: FLOOR,
  TEAM_LEAD: [...FLOOR, "kanban.edit", "kanban.restock", "inventory.adjust", "sop.edit", "andon.respond", "kaizen.review", "labels.print", "dashboard.view", "output.enter", "quality.manage", "training.manage", "timer.manage"],
  MATERIAL_HANDLER: [...FLOOR, "kanban.restock", "kanban.edit", "inventory.adjust", "inventory.edit", "locations.edit", "andon.respond", "labels.print", "dashboard.view"],
  MAINT_TECH: [...FLOOR, "maintenance.work", "machines.edit", "sop.edit", "andon.respond", "labels.print", "dashboard.view"],
  QUALITY: [...FLOOR, "sop.edit", "andon.respond", "dashboard.view", "quality.manage"],
  PURCHASER: [...FLOOR, "inventory.edit", "kanban.edit", "kanban.restock", "dashboard.view"],
  SHOP_MANAGER: [
    ...FLOOR,
    "kanban.restock",
    "kanban.edit",
    "inventory.adjust",
    "inventory.edit",
    "locations.edit",
    "machines.edit",
    "maintenance.work",
    "sop.edit",
    "sop.publish",
    "andon.respond",
    "kaizen.review",
    "labels.print",
    "people.edit",
    "settings.edit",
    "audit.view",
    "dashboard.view",
    "output.enter",
    "quality.manage",
    "training.manage",
    "timer.manage",
  ],
  EXECUTIVE: ["quality.log", "training.view", "scan", "inventory.view", "sop.view", "dashboard.view", "audit.view"],
  ADMIN: [
    ...FLOOR,
    "kanban.restock",
    "kanban.edit",
    "inventory.adjust",
    "inventory.edit",
    "locations.edit",
    "machines.edit",
    "maintenance.work",
    "sop.edit",
    "sop.publish",
    "andon.respond",
    "kaizen.review",
    "labels.print",
    "people.edit",
    "settings.edit",
    "audit.view",
    "dashboard.view",
    "output.enter",
    "quality.manage",
    "training.manage",
    "timer.manage",
  ],
};

export const ROLE_LABELS: Record<Role, string> = {
  BUILDER: "Builder",
  FINISHER: "Finisher",
  TEAM_LEAD: "Team lead",
  MATERIAL_HANDLER: "Material handler",
  MAINT_TECH: "Maintenance tech",
  QUALITY: "Quality inspector",
  PURCHASER: "Purchaser",
  SHOP_MANAGER: "Shop manager",
  EXECUTIVE: "Executive",
  ADMIN: "Admin",
};

export function permissionsFor(roles: Role[]): Set<Permission> {
  const out = new Set<Permission>();
  for (const r of roles) for (const p of ROLE_PERMISSIONS[r] ?? []) out.add(p);
  return out;
}
