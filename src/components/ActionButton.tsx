"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFlash } from "./Flash";

const TONES = {
  primary: "bg-raw text-white",
  danger: "bg-hold text-white",
  success: "bg-ready text-white",
  warn: "bg-wip text-slate-900",
  neutral: "bg-white text-slate-900 border-2 border-slate-300",
} as const;

/** Full-width 80 px floor button that runs one action (UI-1). */
export function ActionButton({
  type,
  payload,
  label,
  sub,
  tone = "primary",
  confirm,
  then,
}: {
  type: string;
  payload: unknown;
  label: string;
  sub?: string;
  tone?: keyof typeof TONES;
  confirm?: string;
  then?: "refresh" | "back" | string;
}) {
  const { run } = useFlash();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      className={`floor-btn ${sub ? "flex-col" : ""} ${TONES[tone]} disabled:opacity-60`}
      onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        setBusy(true);
        const r = await run(type, payload);
        setBusy(false);
        if (r.ok) {
          if (then === "back") router.back();
          else if (then && then !== "refresh") router.push(then);
          else router.refresh();
        }
      }}
    >
      <span>{label}</span>
      {sub && <span className="block text-base font-normal opacity-90">{sub}</span>}
    </button>
  );
}

/** Compact office-style action button (same action pipeline). */
export function SmallAction({ type, payload, label, tone = "primary", confirm }: { type: string; payload: unknown; label: string; tone?: "primary" | "neutral" | "danger" | "success"; confirm?: string }) {
  const { run } = useFlash();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const cls = { primary: "btn", neutral: "btn-secondary", danger: "btn-danger", success: "btn bg-ready" }[tone];
  return (
    <button
      disabled={busy}
      className={`${cls} text-sm`}
      onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        setBusy(true);
        const r = await run(type, payload);
        setBusy(false);
        if (r.ok) router.refresh();
      }}
    >
      {label}
    </button>
  );
}
