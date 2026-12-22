import { notFound } from "next/navigation";
import type { Role } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/permissions";
import { Shell, PageTitle } from "@/components/Shell";
import { saveUser } from "../actions";

export default async function PersonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; err?: string }> }) {
  const me = await requireUser("people.edit");
  const { id } = await params;
  const sp = await searchParams;
  const u =
    id === "new"
      ? null
      : await db.user.findUnique({ where: { id }, include: { roles: true, groupMembers: true, memberships: true } });
  if (id !== "new" && (!u || u.companyId !== me.companyId)) notFound();
  const groups = await db.group.findMany({ where: { facilityId: me.facilityId }, orderBy: { name: "asc" } });
  const roleSet = new Set(u?.roles.filter((r) => r.facilityId === null || r.facilityId === me.facilityId).map((r) => r.role) ?? ["BUILDER"]);
  const isAdmin = me.roles.includes("ADMIN");
  const badge = u ? await db.qrCode.findFirst({ where: { recordTable: "User", recordId: u.id, status: "active" } }) : null;
  return (
    <Shell user={me} crumb={u?.name}>
      <PageTitle sub={badge ? `Badge ${badge.shortId}` : undefined}>{u ? u.name : "Add person"}</PageTitle>
      {sp.saved && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Saved.</p>}
      {sp.err && <p className="mb-3 rounded-lg bg-red-100 p-3 text-hold">{sp.err}</p>}
      <form action={saveUser} className="card grid max-w-3xl gap-4 sm:grid-cols-2">
        {u && <input type="hidden" name="id" value={u.id} />}
        <div>
          <label className="label">Name</label>
          <input name="name" className="input" required defaultValue={u?.name ?? ""} />
        </div>
        <div>
          <label className="label">Shop tablet PIN (4-6 digits)</label>
          <input name="pin" className="input" inputMode="numeric" pattern="\d{4,6}" placeholder={u?.pinLookup ? "•••• (leave blank to keep)" : ""} />
        </div>
        <div>
          <label className="label">Email (office sign-in, optional)</label>
          <input name="email" type="email" className="input" defaultValue={u?.email ?? ""} />
        </div>
        <div>
          <label className="label">Password</label>
          <input name="password" type="password" className="input" placeholder={u?.passwordHash ? "(leave blank to keep)" : ""} autoComplete="new-password" />
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="label">Roles at this facility</legend>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {(Object.keys(ROLE_LABELS) as Role[])
              .filter((r) => isAdmin || (r !== "ADMIN" && r !== "EXECUTIVE"))
              .map((r) => (
                <label key={r} className="flex items-center gap-2">
                  <input type="checkbox" name="roles" value={r} defaultChecked={roleSet.has(r)} /> {ROLE_LABELS[r]}
                </label>
              ))}
          </div>
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="label">Gets tasks and alerts for (responder groups)</legend>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {groups.map((g) => (
              <label key={g.id} className="flex items-center gap-2">
                <input type="checkbox" name="groups" value={g.id} defaultChecked={u?.groupMembers.some((m) => m.groupId === g.id)} /> {g.name}
              </label>
            ))}
          </div>
        </fieldset>
        {me.facilities.length > 1 && (
          <fieldset className="sm:col-span-2">
            <legend className="label">Facilities</legend>
            {me.facilities.map((f) => (
              <label key={f.id} className="mr-4 inline-flex items-center gap-2">
                <input type="checkbox" name="facilities" value={f.id} defaultChecked={u ? u.memberships.some((m) => m.facilityId === f.id) : f.id === me.facilityId} /> {f.name}
              </label>
            ))}
          </fieldset>
        )}
        {u && (
          <label className="flex items-center gap-2">
            <input type="checkbox" name="active" value="on" defaultChecked={u.active} /> Active (uncheck to stop this person signing in)
          </label>
        )}
        <div className="sm:col-span-2">
          <button className="btn">Save</button>
        </div>
      </form>
    </Shell>
  );
}
