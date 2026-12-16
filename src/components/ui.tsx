import Link from "next/link";

export const MACHINE_STATUS: Record<string, { label: string; cls: string }> = {
  RUNNING: { label: "Running", cls: "bg-green-100 text-green-800" },
  RUNNING_WITH_ISSUE: { label: "Running with issue", cls: "bg-amber-100 text-amber-900" },
  DOWN: { label: "DOWN", cls: "bg-hold text-white" },
  UNDER_PM: { label: "Under PM", cls: "bg-blue-100 text-blue-800" },
  RETIRED: { label: "Retired", cls: "bg-slate-200 text-slate-600" },
};

export function Pill({ children, cls }: { children: React.ReactNode; cls: string }) {
  return <span className={`pill ${cls}`}>{children}</span>;
}

export function MachineStatusPill({ status }: { status: string }) {
  const s = MACHINE_STATUS[status] ?? { label: status, cls: "bg-slate-100" };
  return <Pill cls={s.cls}>{s.label}</Pill>;
}

export function LinkButton({ href, children, tone = "neutral", sub }: { href: string; children: React.ReactNode; tone?: "primary" | "neutral" | "danger" | "warn" | "success"; sub?: string }) {
  const cls = {
    primary: "bg-raw text-white",
    neutral: "bg-white text-slate-900 border-2 border-slate-300",
    danger: "bg-hold text-white",
    warn: "bg-wip text-slate-900",
    success: "bg-ready text-white",
  }[tone];
  return (
    <Link href={href} className={`floor-btn flex-col ${cls}`}>
      <span>{children}</span>
      {sub && <span className="text-base font-normal opacity-90">{sub}</span>}
    </Link>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500">{children}</p>;
}

export function ago(d: Date | string | null | undefined) {
  if (!d) return "";
  const ms = Date.now() - new Date(d).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

export function Photo({ id, className }: { id: string | null | undefined; className?: string }) {
  if (!id) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/attachments/${id}`} alt="" className={className ?? "h-24 w-24 rounded-lg object-cover"} />;
}
