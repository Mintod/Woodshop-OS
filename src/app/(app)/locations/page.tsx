import Link from "next/link";
import type { Location } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { qrFor } from "@/lib/qr";
import { Shell, PageTitle } from "@/components/Shell";
import { Empty } from "@/components/ui";
import { createLocation, archiveLocation } from "./actions";

/** Screen 10: locations tree; add zones, racks, shelves, bins; print location labels. */
export default async function LocationsPage({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  const user = await requireUser("inventory.view");
  const { added } = await searchParams;
  const locs = await db.location.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { code: "asc" } });
  const codes = await qrFor(db, "Location", locs.map((l) => l.id));
  const children = new Map<string | null, Location[]>();
  for (const l of locs) children.set(l.parentId, [...(children.get(l.parentId) ?? []), l]);
  const edit = user.perms.has("locations.edit");

  const render = (parentId: string | null, depth: number): React.ReactNode =>
    (children.get(parentId) ?? []).map((l) => (
      <li key={l.id}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1" style={{ paddingLeft: depth * 20 }}>
          <span className="font-mono font-semibold">{l.code}</span>
          <span className="text-slate-600">{l.name !== l.code ? l.name : ""}</span>
          <span className="text-xs uppercase text-slate-400">{l.type.toLowerCase()}</span>
          {codes.get(l.id) && (
            <Link href={`/s/${codes.get(l.id)}`} className="text-xs text-raw underline">
              {codes.get(l.id)}
            </Link>
          )}
          {edit && (
            <form action={archiveLocation} className="ml-auto">
              <input type="hidden" name="id" value={l.id} />
              <button className="text-xs text-slate-400 hover:text-hold">archive</button>
            </form>
          )}
        </div>
        <ul>{render(l.id, depth + 1)}</ul>
      </li>
    ));

  return (
    <Shell user={user}>
      <PageTitle
        sub="Where inventory physically sits: zone > rack > shelf > bin. Codes match the printed label scheme."
        actions={
          user.perms.has("labels.print") && (
            <Link href="/labels?type=LOC" className="btn-secondary">
              Print location labels
            </Link>
          )
        }
      >
        Locations
      </PageTitle>
      {added && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Added {added}.</p>}
      {edit && (
        <form action={createLocation} className="card mb-6 flex flex-wrap items-end gap-2">
          <div>
            <label className="label">Inside</label>
            <select name="parentId" className="input w-56">
              <option value="">(top level zone)</option>
              {locs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Code segment</label>
            <input name="segment" className="input w-28 uppercase" placeholder="HW or 3" required />
          </div>
          <div>
            <label className="label">Name</label>
            <input name="name" className="input w-56" placeholder="Hardware wall" />
          </div>
          <div>
            <label className="label">Type</label>
            <select name="type" className="input w-32" defaultValue="SHELF">
              <option value="ZONE">Zone</option>
              <option value="RACK">Rack</option>
              <option value="SHELF">Shelf</option>
              <option value="BIN">Bin</option>
              <option value="LANE">Lane</option>
              <option value="STATION">Station</option>
            </select>
          </div>
          <button className="btn">Add location</button>
        </form>
      )}
      {locs.length === 0 ? <Empty>No locations yet. Start with zones like HW (hardware wall), LUM (lumber rack), FIN (finishing).</Empty> : <ul className="card">{render(null, 0)}</ul>}
    </Shell>
  );
}
