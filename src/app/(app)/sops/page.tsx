import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { SOP_TYPES, sopTypeLabel } from "@/lib/sopTypes";
import { Shell, PageTitle } from "@/components/Shell";
import { Empty, Pill } from "@/components/ui";

/** Screen 15: SOP library. Search titles and steps, filter by machine or type; editors also see drafts and inactive SOPs. */
export default async function SopLibrary({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; machine?: string; show?: string }> }) {
  const user = await requireUser("sop.view");
  const sp = await searchParams;
  const edit = user.perms.has("sop.edit");
  const inactive = edit && sp.show === "inactive";
  const type = SOP_TYPES.find((t) => t === sp.type);
  const q = sp.q?.trim();
  const has = { contains: q, mode: "insensitive" as const };
  const [sops, machines] = await Promise.all([
    db.sop.findMany({
      where: {
        companyId: user.companyId,
        archivedAt: inactive ? { not: null } : null,
        OR: [{ facilityId: user.facilityId }, { facilityId: null }],
        ...(q
          ? {
              AND: {
                OR: [
                  { title: has },
                  { versions: { some: { status: edit ? { not: "SUPERSEDED" as const } : ("PUBLISHED" as const), steps: { some: { OR: [{ text: has }, { keyPoint: has }, { safety: has }] } } } } },
                ],
              },
            }
          : {}),
        ...(edit ? {} : { versions: { some: { status: "PUBLISHED" as const } } }),
        ...(type ? { type } : {}),
        ...(sp.machine ? { machines: { some: { machineId: sp.machine } } } : {}),
      },
      include: { versions: { where: { status: { not: "SUPERSEDED" } }, orderBy: { version: "desc" } }, machines: { include: { machine: true } } },
      orderBy: { title: "asc" },
    }),
    db.machine.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" } }),
  ]);
  const filtered = !!(q || type || sp.machine);
  return (
    <Shell user={user}>
      <PageTitle
        sub="Standard operating procedures: setups, procedures and safety"
        actions={
          edit && (
            <Link href="/sops/new" className="btn min-h-[56px] px-6 text-lg">
              + New SOP
            </Link>
          )
        }
      >
        SOPs
      </PageTitle>
      {edit && (
        <div className="mb-3 flex gap-2">
          <Link href="/sops" className={inactive ? "btn-secondary" : "btn"}>
            Active
          </Link>
          <Link href="/sops?show=inactive" className={inactive ? "btn" : "btn-secondary"}>
            Inactive
          </Link>
        </div>
      )}
      <form className="mb-4 flex flex-wrap gap-2">
        {inactive && <input type="hidden" name="show" value="inactive" />}
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search titles and steps" aria-label="Search SOPs" className="input min-h-[56px] w-64 text-lg" />
        <select name="machine" aria-label="Machine" defaultValue={sp.machine ?? ""} className="input min-h-[56px] w-auto">
          <option value="">All machines</option>
          {machines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select name="type" aria-label="Type" defaultValue={type ?? ""} className="input min-h-[56px] w-auto">
          <option value="">All types</option>
          {SOP_TYPES.map((t) => (
            <option key={t} value={t}>
              {sopTypeLabel(t)}
            </option>
          ))}
        </select>
        <button className="btn-secondary min-h-[56px]">Search</button>
      </form>
      {sops.length === 0 && <Empty>{filtered ? "No SOPs match that search." : inactive ? "No inactive SOPs." : edit ? "No SOPs yet. Press New SOP to add the first one." : "No SOPs yet."}</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {sops.map((s) => {
          const pub = s.versions.find((v) => v.status === "PUBLISHED");
          const draft = s.versions.find((v) => v.status === "DRAFT" || v.status === "IN_REVIEW");
          return (
            <Link key={s.id} href={`/sops/${s.id}`} className="card block hover:shadow-md">
              <div className="text-xl font-bold">📘 {s.title}</div>
              <div className="mt-1 flex flex-wrap gap-1 text-sm">
                <Pill cls="bg-blue-50 text-raw">{sopTypeLabel(s.type)}</Pill>
                {pub ? <Pill cls="bg-green-100 text-green-800">v{pub.version}</Pill> : <Pill cls="bg-slate-100">not published</Pill>}
                {edit && draft && (
                  <Pill cls="bg-amber-100 text-amber-900">
                    {draft.status === "IN_REVIEW" ? "in review" : "draft"} v{draft.version}
                  </Pill>
                )}
                {s.machines.map((m) => (
                  <Pill key={m.machineId} cls="bg-slate-100">
                    {m.machine.name}
                  </Pill>
                ))}
              </div>
            </Link>
          );
        })}
      </div>
    </Shell>
  );
}
