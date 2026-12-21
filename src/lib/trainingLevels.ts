/** Skill levels, shared by server and client. */
export const LEVELS = [
  { level: 0, label: "Not trained", icon: "0", cls: "bg-white text-slate-500" },
  { level: 1, label: "Learning", icon: "1", cls: "bg-blue-50 text-slate-900" },
  { level: 2, label: "With help", icon: "2", cls: "bg-blue-100 text-slate-900" },
  { level: 3, label: "On their own", mine: "On your own", icon: "3", cls: "bg-blue-300 text-slate-900" },
  { level: 4, label: "Can teach", icon: "4", cls: "bg-blue-700 text-white" },
] as { level: number; label: string; mine?: string; icon: string; cls: string }[];

/** From this level a person can cover the job without help. */
export const ALONE = 3;

export type Coverage = "none" | "one" | "short" | "ok";

/** One person able to do it is the risk to flag, whatever number was asked for. */
export function coverage(able: number, required: number): Coverage {
  if (able === 0) return "none";
  if (able >= required) return "ok";
  return able === 1 ? "one" : "short";
}
