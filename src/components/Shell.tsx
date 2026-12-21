import Link from "next/link";
import type { SessionUser } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";
import { AndonButton } from "./AndonButton";
import { LiveStatus } from "./LiveStatus";
import { FacilitySwitcher, SignOutButton } from "./FacilitySwitcher";

const NAV: { href: string; label: string; perm?: Permission }[] = [
  { href: "/dashboard", label: "Dashboard", perm: "dashboard.view" },
  { href: "/scan", label: "Scan" },
  { href: "/tasks", label: "My tasks" },
  { href: "/kanban", label: "Kanban", perm: "inventory.view" },
  { href: "/inventory", label: "Inventory", perm: "inventory.view" },
  { href: "/locations", label: "Locations", perm: "inventory.view" },
  { href: "/machines", label: "Machines" },
  { href: "/maintenance", label: "Maintenance", perm: "maintenance.report" },
  { href: "/sops", label: "Standard work", perm: "sop.view" },
  { href: "/andon", label: "Andon" },
  { href: "/kaizen", label: "Improvement" },
  { href: "/labels", label: "Labels", perm: "labels.print" },
  { href: "/people", label: "People", perm: "people.edit" },
  { href: "/settings", label: "Settings", perm: "settings.edit" },
  { href: "/audit", label: "Audit log", perm: "audit.view" },
];

/**
 * App frame. Floor mode (shared tablets): big bottom bar with Home, Scan, Tasks and the red
 * Andon button on every screen (section 13). Both modes show the same top menu, filtered by role.
 */
export function Shell({ user, children, andonContext }: { user: SessionUser; children: React.ReactNode; andonContext?: { machineId?: string; workCenterId?: string; locationText?: string } }) {
  const nav = NAV.filter((n) => !n.perm || user.perms.has(n.perm));
  const floor = user.mode === "floor";
  return (
    <div className={floor ? "floor min-h-screen pb-28" : "min-h-screen"}>
      <LiveStatus />
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
          <Link href="/" className="text-xl font-black tracking-tight">
            Shop<span className="text-raw">OS</span>
          </Link>
          <FacilitySwitcher current={user.facilityId} facilities={user.facilities} />
          <span className="ml-auto text-slate-600">{user.name}</span>
          <SignOutButton />
        </div>
        {/* Same menu for PIN (floor) and email (office) sign-in; each person sees what their role allows. */}
        {(
          <nav className={`mx-auto flex max-w-6xl flex-wrap gap-1 px-2 pb-2 ${floor ? "text-base" : "text-sm"}`}>
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-md text-slate-700 hover:bg-slate-100 ${floor ? "px-3 py-2" : "px-2 py-1"}`}>
                {n.label}
                {n.href === "/tasks" && <span data-task-badge className="ml-1 hidden min-w-[1.25rem] items-center justify-center rounded-full bg-hold px-1 text-xs text-white" />}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-4">{children}</main>
      {floor && (
        <nav className="no-print fixed inset-x-0 bottom-0 z-[60] border-t border-slate-300 bg-white p-2">
          <div className="mx-auto flex max-w-3xl gap-2">
            <Link href="/" className="flex min-h-[64px] flex-1 flex-col items-center justify-center rounded-xl bg-slate-100 text-sm font-bold">
              <span className="text-2xl">🏠</span>Home
            </Link>
            <Link href="/scan" className="flex min-h-[64px] flex-[1.5] flex-col items-center justify-center rounded-xl bg-raw text-sm font-bold text-white">
              <span className="text-2xl">📷</span>Scan
            </Link>
            <Link href="/tasks" className="relative flex min-h-[64px] flex-1 flex-col items-center justify-center rounded-xl bg-slate-100 text-sm font-bold">
              <span className="text-2xl">✅</span>Tasks
              <span data-task-badge className="absolute right-2 top-1 hidden min-w-[1.5rem] items-center justify-center rounded-full bg-hold px-1 text-xs text-white" />
            </Link>
            <AndonButton compact context={andonContext} />
          </div>
        </nav>
      )}
    </div>
  );
}

export function PageTitle({ children, sub, actions }: { children: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold">{children}</h1>
        {sub && <p className="text-slate-600">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
