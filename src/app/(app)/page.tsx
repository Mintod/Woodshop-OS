import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingAcks } from "@/lib/sop";
import { Shell } from "@/components/Shell";
import { LinkButton } from "@/components/ui";
import { navFor } from "@/lib/nav";
import { AndonButton } from "@/components/AndonButton";

/** Home for everyone, PIN or email: SOPs to acknowledge (SOP-5), quick actions, main tools, then the rest by group. */
export default async function Home() {
  const user = await requireUser();
  const [main, ...rest] = navFor(user.perms);
  const acks = await pendingAcks(db, user.id, user.facilityId);
  return (
    <Shell user={user}>
      <h1 className="mb-4 text-3xl font-bold">Hi {user.name.split(" ")[0]}</h1>
      {acks.length > 0 && (
        <div className="mb-4 rounded-2xl bg-amber-100 p-4">
          <h2 className="mb-2 text-xl font-bold text-amber-900">Updated procedures to read</h2>
          <ul className="space-y-2">
            {acks.map((v) => (
              <li key={v.id}>
                <Link href={`/sops/${v.sopId}`} className="text-lg font-semibold text-amber-900 underline">
                  📘 {v.sop.title} (v{v.version})
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <LinkButton href="/scan" tone="primary" sub="Bin, machine, location, badge">
          📷 Scan a label
        </LinkButton>
        <LinkButton href="/kaizen/new" tone="success" sub="Takes under a minute">
          💡 I have an idea
        </LinkButton>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {main.items.map((n) => (
          <Link key={n.href} href={n.href} className="flex min-h-[150px] flex-col items-center justify-center rounded-2xl border-2 border-slate-300 bg-white p-3 text-center shadow-sm hover:border-raw active:scale-[0.99]">
            <span className="text-5xl">{n.icon}</span>
            <span className="mt-2 text-2xl font-bold">{n.label}</span>
            <span className="text-base text-slate-600">{n.sub}</span>
          </Link>
        ))}
      </div>
      <div className="mt-4">
        <AndonButton />
      </div>
      {rest.map((g) => (
        <section key={g.key} className="mt-6">
          <h2 className="mb-2 text-lg font-bold text-slate-700">{g.title}</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {g.items
              .filter((n) => n.href !== "/scan")
              .map((n) => (
                <Link key={n.href} href={n.href} className="flex min-h-[64px] items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 hover:border-raw">
                  <span className="text-3xl">{n.icon}</span>
                  <span>
                    <span className="block text-lg font-bold leading-tight">{n.label}</span>
                    <span className="block text-sm text-slate-600">{n.sub}</span>
                  </span>
                </Link>
              ))}
          </div>
        </section>
      ))}
    </Shell>
  );
}
