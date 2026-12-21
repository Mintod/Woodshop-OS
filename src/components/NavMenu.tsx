"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { NavGroup } from "@/lib/nav";
import { SignOutButton } from "./FacilitySwitcher";

/** Top-right ☰ menu with every page this person's role allows, the same for PIN and email sign-in. */
export function NavMenu({ groups, userName }: { groups: NavGroup[]; userName: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative ml-auto">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Menu"
        onClick={() => setOpen((o) => !o)}
        className="relative flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-slate-200 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50"
      >
        <span className="hidden max-w-[12rem] truncate sm:inline">{userName}</span>
        <span className="text-2xl leading-none">{open ? "✕" : "☰"}</span>
        <span data-task-badge className="absolute -right-1 -top-1 hidden min-w-[1.25rem] items-center justify-center rounded-full bg-hold px-1 text-xs text-white" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[70] mt-2 max-h-[80vh] w-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-2 shadow-xl">
          <div className="border-b border-slate-100 px-4 pb-2 text-sm text-slate-500">
            Signed in as <b className="text-slate-800">{userName}</b>
          </div>
          <nav className="py-1">
            {[{ key: "home", title: "", items: [{ href: "/", label: "Home", icon: "🏠" }] }, ...groups].map((g) => (
              <div key={g.key}>
                {g.title && <h2 className="px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-slate-500">{g.title}</h2>}
                {g.items.map((n) => {
                  const active = path === n.href || (n.href !== "/" && path.startsWith(`${n.href}/`));
                  return (
                    <Link key={n.href} href={n.href} className={`flex min-h-[48px] items-center gap-3 px-4 text-lg ${active ? "bg-blue-50 font-bold text-raw" : "text-slate-800 hover:bg-slate-50"}`}>
                      <span className="w-7 text-center text-xl">{n.icon}</span>
                      <span className="flex-1">{n.label}</span>
                      {n.href === "/tasks" && <span data-task-badge className="hidden min-w-[1.5rem] items-center justify-center rounded-full bg-hold px-1 text-xs text-white" />}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="border-t border-slate-100 px-2 pt-1">
            <SignOutButton className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-2 text-left text-lg text-slate-700 hover:bg-slate-50" />
          </div>
        </div>
      )}
    </div>
  );
}
