import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { qrFor } from "@/lib/qr";
import { Shell, PageTitle } from "@/components/Shell";
import { Empty, MachineStatusPill } from "@/components/ui";

/** Screen 12: machine list. */
export default async function Machines() {
  const user = await requireUser();
  const machines = await db.machine.findMany({
    where: { facilityId: user.facilityId, archivedAt: null },
    include: { department: true, _count: { select: { sops: true } } },
    orderBy: [{ department: { name: "asc" } }, { name: "asc" }],
  });
  const codes = await qrFor(db, "Machine", machines.map((m) => m.id));
  return (
    <Shell user={user}>
      <PageTitle
        actions={
          user.perms.has("machines.edit") && (
            <>
              <Link className="btn" href="/machines/new">
                New machine
              </Link>
              <Link className="btn-secondary" href="/labels?type=MCH">
                Print machine labels
              </Link>
            </>
          )
        }
      >
        Machines
      </PageTitle>
      {machines.length === 0 && <Empty>No machines yet.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {machines.map((m) => (
          <Link key={m.id} href={`/machines/${m.id}`} className={`card block hover:shadow-md ${m.status === "DOWN" ? "border-2 border-hold" : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-lg font-bold">{m.name}</div>
                <div className="text-sm text-slate-600">{[m.make, m.model].filter(Boolean).join(" ")}</div>
                <div className="text-sm text-slate-500">
                  {m.department?.name ?? "No department"} · {m._count.sops} SOP{m._count.sops === 1 ? "" : "s"} · {codes.get(m.id)}
                </div>
              </div>
              <MachineStatusPill status={m.status} />
            </div>
          </Link>
        ))}
      </div>
    </Shell>
  );
}
