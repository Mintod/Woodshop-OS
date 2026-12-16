/** INV-2: editable later in settings; these are the seed defaults. */
export const CATEGORIES = ["Lumber", "Sheet goods", "Hardware", "Consumables", "Finishing materials", "Tooling", "Packaging", "Shop supplies", "Spare parts"];

/** The 8 wastes, for kaizen suggestions (KZN-1). */
export const WASTES = [
  { key: "motion", label: "Extra motion", icon: "🚶" },
  { key: "waiting", label: "Waiting", icon: "⏳" },
  { key: "inventory", label: "Too much stock", icon: "📦" },
  { key: "overproduction", label: "Making too much", icon: "🏭" },
  { key: "defects", label: "Defects / rework", icon: "❌" },
  { key: "overprocessing", label: "Extra steps", icon: "🔁" },
  { key: "transport", label: "Moving stuff around", icon: "🚚" },
  { key: "talent", label: "Unused ideas / skills", icon: "💡" },
];
