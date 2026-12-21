import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingAcks } from "@/lib/sop";
import { Shell } from "@/components/Shell";
import { LinkButton } from "@/components/ui";
import { AndonButton } from "@/components/AndonButton";

/** Floor home: scan first, plus any SOPs this person must acknowledge (SOP-5). */
export default async function Home() {
  const user = await requireUser();
  if (user.mode === "office" && user.perms.has("dashboard.view")) redirect("/dashboard");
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
      <div className="grid gap-3 sm:grid-cols-2">
        <LinkButton href="/scan" tone="primary" sub="Bin, machine, location, badge">
          📷 Scan a label
        </LinkButton>
        <LinkButton href="/tasks" sub="Assigned to you or your team">
          ✅ My tasks
        </LinkButton>
        <LinkButton href="/sops" sub="Setups, procedures, safety">
          📘 Standard work
        </LinkButton>
        <LinkButton href="/machines" sub="Report an issue">
          ⚙️ Machines
        </LinkButton>
        <LinkButton href="/kaizen/new" tone="success" sub="Takes under a minute">
          💡 I have an idea
        </LinkButton>
        <LinkButton href="/andon" sub="Open calls and responses">
          🚨 Andon board
        </LinkButton>
        {user.perms.has("kanban.edit") && (
          <LinkButton href="/kanban" sub="Refill board, design and print cards">
            🗂️ Kanban cards
          </LinkButton>
        )}
        {user.perms.has("labels.print") && (
          <LinkButton href="/labels" sub="Bin, location and machine labels">
            🏷️ Print labels
          </LinkButton>
        )}
        {user.perms.has("inventory.edit") && (
          <LinkButton href="/inventory" sub="Items, suppliers, stock">
            📦 Inventory
          </LinkButton>
        )}
        {user.perms.has("dashboard.view") && (
          <LinkButton href="/dashboard" sub="Shop overview and full menu">
            📊 Dashboard
          </LinkButton>
        )}
      </div>
      <div className="mt-4">
        <AndonButton />
      </div>
    </Shell>
  );
}
