"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { crumbsFor } from "@/lib/crumbs";
import type { NavGroup } from "@/lib/nav";

/** "Home › Kanban › Wood screws" above every page, so people can see where they are and step back. */
export function Crumbs({ groups, name }: { groups: NavGroup[]; name?: string }) {
  const trail = crumbsFor(usePathname(), groups, name);
  if (trail.length === 0) return null;
  return (
    <nav aria-label="Where you are" className="no-print -mt-2 mb-1">
      <ol className="flex flex-wrap items-center text-slate-600">
        {trail.map((c, i) => (
          <li key={i} className="flex min-w-0 items-center">
            {i > 0 && (
              <span aria-hidden className="px-1 text-slate-400">
                ›
              </span>
            )}
            {c.href ? (
              <Link href={c.href} className="flex min-h-[44px] min-w-[44px] items-center px-1 font-semibold text-raw underline-offset-2 hover:underline">
                <span className="max-w-[14rem] truncate">{c.label}</span>
              </Link>
            ) : (
              <span aria-current="page" className="max-w-[16rem] truncate px-1 sm:max-w-[28rem]">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
