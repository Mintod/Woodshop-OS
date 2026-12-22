import Link from "next/link";
import type { SessionUser } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { AndonButton } from "./AndonButton";
import { LiveStatus } from "./LiveStatus";
import { FacilitySwitcher } from "./FacilitySwitcher";
import { Crumbs } from "./Crumbs";
import { NavMenu } from "./NavMenu";

/**
 * App frame. Floor mode (shared tablets): big bottom bar with Home, Scan, Tasks and the red
 * Andon button on every screen (section 13). Both modes have the same top-right ☰ menu, filtered by role.
 */
export function Shell({ user, children, andonContext, crumb }: { user: SessionUser; children: React.ReactNode; /** Name of the open record, for the trail at the top */ crumb?: string; andonContext?: { machineId?: string; workCenterId?: string; locationText?: string } }) {
  const floor = user.mode === "floor";
  const groups = navFor(user.perms);
  return (
    <div className={floor ? "floor min-h-screen pb-28" : "min-h-screen"}>
      <LiveStatus />
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-x-4 px-4 py-2">
          <Link href="/" className="text-xl font-black tracking-tight">
            Shop<span className="text-raw">OS</span>
          </Link>
          <FacilitySwitcher current={user.facilityId} facilities={user.facilities} />
          <NavMenu groups={groups} userName={user.name} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-4">
        <Crumbs groups={groups} name={crumb} />
        {children}
      </main>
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
