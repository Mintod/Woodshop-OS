import type { Config } from "tailwindcss";

// Shop color code (from the Joy Valley lean template pack):
// blue = raw material, yellow = WIP, green = ready to ship, red = hold / problem.
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        raw: "#1d4ed8",
        wip: "#eab308",
        ready: "#16a34a",
        hold: "#dc2626",
      },
      fontSize: { floor: ["18px", "26px"] },
    },
  },
  plugins: [],
} satisfies Config;
