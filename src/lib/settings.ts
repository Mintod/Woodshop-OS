import type { AndonCategory } from "@prisma/client";

/** Daily targets for the dashboard; null means no target set. */
export type OutputTargets = { pieces: number | null; dollarsPerHour: number | null; minutesPerPiece: number | null };

/** Facility-level settings with defaults from the requirements doc (AND-5, section 11.2). */
export type FacilitySettings = {
  andonAckMinutes: number; // escalate to team lead
  andonResolveMinutes: number; // escalate to shop manager
  machineDownAckMinutes: number;
  machineIssueAckHours: number;
  bothBinsEmptyHours: number;
  /** Responder group code per andon category (AND-2) */
  andonGroups: Record<AndonCategory, string>;
  kanbanGroup: string;
  maintenanceGroup: string;
  leadGroup: string;
  managerGroup: string;
  minMaxEnabled: boolean;
  outputTargets: OutputTargets;
  /** Labor cost per hour used to rank quality problems by dollars; null ranks by time */
  qualityHourlyCost: number | null;
};

export const DEFAULT_SETTINGS: FacilitySettings = {
  andonAckMinutes: 5,
  andonResolveMinutes: 30,
  machineDownAckMinutes: 15,
  machineIssueAckHours: 24,
  bothBinsEmptyHours: 2,
  andonGroups: {
    MATERIAL: "MATERIAL",
    MACHINE: "MAINT",
    QUALITY: "LEADS",
    HELP: "LEADS",
    SAFETY: "MANAGERS",
  },
  kanbanGroup: "MATERIAL",
  maintenanceGroup: "MAINT",
  leadGroup: "LEADS",
  managerGroup: "MANAGERS",
  minMaxEnabled: true,
  outputTargets: { pieces: null, dollarsPerHour: null, minutesPerPiece: null },
  qualityHourlyCost: null,
};

export function facilitySettings(raw: unknown): FacilitySettings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<FacilitySettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    andonGroups: { ...DEFAULT_SETTINGS.andonGroups, ...(s.andonGroups ?? {}) },
    outputTargets: { ...DEFAULT_SETTINGS.outputTargets, ...(s.outputTargets ?? {}) },
  };
}
