import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/permissions";
import { Shell, PageTitle } from "@/components/Shell";
import { Pill } from "@/components/ui";

export default async function People() {
  const user = await requireUser("people.edit");
  const users = await db.user.findMany({
    where: { companyId: user.companyId, memberships: { some: { facilityId: user.facilityId } } },
    include: { roles: true, groupMembers: { include: { group: true } } },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  return (
    <Shell user={user}>
      <PageTitle
        actions={
          <>
            <Link href="/people/new" className="btn">
              Add person
            </Link>
            <Link href="/labels/print?type=EMP&format=5163" target="_blank" className="btn-secondary">
              Print badges
            </Link>
          </>
        }
      >
        People
      </PageTitle>
      <div className="overflow-x-auto rounded-xl bg-white">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Sign-in</th>
              <th>Roles here</th>
              <th>Gets tasks for</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                <td>
                  <Link href={`/people/${u.id}`} className="font-semibold text-raw hover:underline">
                    {u.name}
                  </Link>
                  {!u.active && " (inactive)"}
                </td>
                <td className="text-xs">
                  {u.pinLookup ? "PIN" : ""} {u.email ? `· ${u.email}` : ""}
                </td>
                <td className="space-x-1">
                  {u.roles
                    .filter((r) => r.facilityId === null || r.facilityId === user.facilityId)
                    .map((r) => (
                      <Pill key={r.id} cls="bg-slate-100">
                        {ROLE_LABELS[r.role]}
                      </Pill>
                    ))}
                </td>
                <td className="text-xs">{u.groupMembers.filter((g) => g.group.facilityId === user.facilityId).map((g) => g.group.name).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
