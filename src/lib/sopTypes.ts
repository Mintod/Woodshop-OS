import type { SopType } from "@prisma/client";

export const SOP_TYPES: SopType[] = ["OPERATING", "SETUP", "TOOLING", "SAFETY", "MAINTENANCE", "QUALITY", "PROCESS", "FINISHING"];
export const sopTypeLabel = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();
