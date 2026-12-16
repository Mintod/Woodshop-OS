import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { Empty, Pill } from "@/components/ui";
import { createSop } from "./actions";

const TYPES = ["OPERATING", "SETUP", "TOOLING", "SAFETY", "MAINTENANCE", "QUALITY", "PROCESS", "FINISHING"];
const label = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

/** Screen 15: SOP library. Search and filter by machine or type. */
export default async function SopLibrary({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; machine?: string }> }) {
  const user = await requireUser("sop.view");
  const sp = await searchParams;
  const [sops, machines] = await Promise.all([
    db.sop.findMany({
      where: {
        companyId: user.companyId,
        archivedAt: null,
        OR: [{ facilityId: user.facilityId }, { facilityId: null }],
        ...(sp.q ? { title: { contains: sp.q, mode: "insensitive" } } : {}),
        ...(sp.type ? { type: sp.type as "SETUP" } : {}),
        ...(sp.machine ? { machines: { some: { machineId: sp.machine } } } : {}),
      },
      include: { versions: { orderBy: { version: "desc" } }, machines: { include: { machine: true } } },
      orderBy: { title: "asc" },
    }),
    db.machine.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" } }),
  ]);
  const edit = user.perms.has("sop.edit");
  const visible = sops.filter((s) => edit || s.versions.some((v) => v.status === "PUBLISHED"));
  return (
    <Shell user={user}>
      <PageTitle sub="Setups, procedures and safety, at the machine">Standard work</PageTitle>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search" className="input min-h-[56px] w-64 text-lg" />
        <select name="machine" defaultValue={sp.machine ?? ""} className="input min-h-[56px] w-auto">
          <option value="">All machines</option>
          {machines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select name="type" defaultValue={sp.type ?? ""} className="input min-h-[56px] w-auto">
          <option value="">All types</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </select>
        <button className="btn-secondary min-h-[56px]">Search</button>
      </form>
      {visible.length === 0 && <Empty>No SOPs yet{edit ? ". Create the first one below." : "."}</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {visible.map((s) => {
          const pub = s.versions.find((v) => v.status === "PUBLISHED");
          const draft = s.versions.find((v) => v.status === "DRAFT" || v.status === "IN_REVIEW");
          return (
            <Link key={s.id} href={`/sops/${s.id}`} className="card block hover:shadow-md">
              <div className="text-xl font-bold">📘 {s.title}</div>
              <div className="mt-1 flex flex-wrap gap-1 text-sm">
                <Pill cls="bg-blue-50 text-raw">{label(s.type)}</Pill>
                {pub ? <Pill cls="bg-green-100 text-green-800">v{pub.version}</Pill> : <Pill cls="bg-slate-100">not published</Pill>}
                {edit && draft && <Pill cls="bg-amber-100 text-amber-900">{draft.status === "IN_REVIEW" ? "in review" : "draft"} v{draft.version}</Pill>}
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
      {edit && (
        <form action={createSop} className="card mt-8 grid max-w-2xl gap-3 sm:grid-cols-2">
          <h2 className="text-xl font-bold sm:col-span-2">New SOP</h2>
          <div className="sm:col-span-2">
            <label className="label">Title</label>
            <input name="title" required className="input" placeholder="Half-blind dovetail setup: drawer boxes" />
          </div>
          <div>
            <label className="label">Type</label>
            <select name="type" className="input">
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {label(t)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Machine</label>
            <select name="machineId" className="input">
              <option value="">None</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="companyWide" /> Share with all facilities
          </label>
          <div className="sm:col-span-2">
            <button className="btn">Create and add steps</button>
          </div>
        </form>
      )}
    </Shell>
  );
}
