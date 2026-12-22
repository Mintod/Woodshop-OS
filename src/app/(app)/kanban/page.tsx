import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtQty, num } from "@/lib/numbers";
import { qrFor } from "@/lib/qr";
import { PUBLISHED, liveSop } from "@/lib/sop";
import { UNSET_LOCATION_CODE } from "@/lib/cardDesign";
import { Shell, PageTitle } from "@/components/Shell";
import { ExportLink } from "@/components/ExportLink";
import { SmallAction } from "@/components/ActionButton";
import { Empty, Pill, ago } from "@/components/ui";

const COLS = [
  { key: "SIGNALED", label: "Signaled" },
  { key: "PICKING", label: "Picking" },
  { key: "ORDERED", label: "Ordered" },
  { key: "RECEIVED", label: "Received" },
] as const;

/** Screen 7: kanban board. Open signals by status, filterable, with age (KAN-7). */
export default async function KanbanPage({ searchParams }: { searchParams: Promise<{ location?: string; supplier?: string; request?: string }> }) {
  const user = await requireUser("inventory.view");
  const sp = await searchParams;
  const canWork = user.perms.has("kanban.restock");
  const [requests, cards, suppliers] = await Promise.all([
    db.replenishmentRequest.findMany({
      where: {
        facilityId: user.facilityId,
        status: { in: ["SIGNALED", "PICKING", "ORDERED", "RECEIVED"] },
        ...(sp.supplier ? { item: { defaultSupplierId: sp.supplier } } : {}),
      },
      include: { item: { include: { defaultSupplier: true } }, kanbanBin: { include: { card: { include: { sop: { include: PUBLISHED } } } } } },
      orderBy: [{ urgent: "desc" }, { createdAt: "asc" }],
    }),
    db.kanbanCard.findMany({
      where: { facilityId: user.facilityId, archivedAt: null },
      include: { item: true, location: true, bins: { orderBy: { label: "asc" } }, sop: { include: PUBLISHED } },
      orderBy: [{ location: { code: "asc" } }],
    }),
    db.supplier.findMany({ where: { companyId: user.companyId }, orderBy: { name: "asc" } }),
  ]);
  const locs = new Map((await db.location.findMany({ where: { facilityId: user.facilityId } })).map((l) => [l.id, l]));
  const filtered = sp.location ? requests.filter((r) => locs.get(r.locationId)?.code.startsWith(sp.location!)) : requests;
  const binCodes = await qrFor(db, "KanbanBin", cards.flatMap((c) => c.bins.map((b) => b.id)));
  const zones = Array.from(new Set([...locs.values()].filter((l) => !l.parentId).map((l) => l.code)));

  return (
    <Shell user={user}>
      <PageTitle
        sub="Bins signaled empty, waiting to be refilled"
        actions={
          <>
            {user.perms.has("kanban.edit") && (
              <>
                <Link href="/kanban/new" className="btn">
                  New kanban card
                </Link>
                <Link href="/labels?type=BIN" className="btn-secondary">
                  Print bin labels
                </Link>
              </>
            )}
            <ExportLink user={user} kind="kanban" />
          </>
        }
      >
        Kanban
      </PageTitle>
      <form className="mb-4 flex flex-wrap gap-2">
        <select name="location" defaultValue={sp.location ?? ""} className="input w-auto">
          <option value="">All areas</option>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <select name="supplier" defaultValue={sp.supplier ?? ""} className="input w-auto">
          <option value="">All suppliers</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="grid gap-3 md:grid-cols-4">
        {COLS.map((col) => {
          const list = filtered.filter((r) => r.status === col.key);
          return (
            <div key={col.key} className="rounded-xl bg-slate-100 p-2">
              <h2 className="mb-2 px-1 font-bold">
                {col.label} <span className="text-slate-500">({list.length})</span>
              </h2>
              <div className="space-y-2">
                {list.map((r) => {
                  const ageH = (Date.now() - r.createdAt.getTime()) / 3600000;
                  const sop = liveSop(r.kanbanBin?.card.sop);
                  const overdue = ageH / 24 > (r.item.leadTimeDays ?? 1);
                  return (
                    <div key={r.id} id={r.id} className={`rounded-lg bg-white p-3 shadow-sm ${r.urgent ? "border-2 border-hold" : overdue ? "border-2 border-wip" : ""} ${sp.request === r.id ? "ring-4 ring-raw" : ""}`}>
                      <div className="font-bold">{r.item.name}</div>
                      <div className="text-sm text-slate-600">
                        {locs.get(r.locationId)?.code}
                        {r.kanbanBin ? ` · bin ${r.kanbanBin.label}` : " · min/max"} · {fmtQty(r.qty)} {r.item.uom}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-xs">
                        {r.urgent && <Pill cls="bg-hold text-white">BOTH EMPTY</Pill>}
                        {overdue && <Pill cls="bg-amber-200 text-amber-900">Overdue</Pill>}
                        <span className="text-slate-500">{ago(r.createdAt)}</span>
                        {r.item.defaultSupplier && <span className="text-slate-500">· {r.item.defaultSupplier.name}</span>}
                      </div>
                      {sop && (
                        <Link href={`/sops/${sop.id}`} className="mt-1 inline-flex min-h-[44px] items-center text-raw underline">
                          📘 {sop.title}
                        </Link>
                      )}
                      {canWork && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {r.status === "SIGNALED" && <SmallAction type="request.status" payload={{ requestId: r.id, status: "PICKING" }} label="Picking" tone="neutral" />}
                          {r.status === "SIGNALED" && <SmallAction type="request.status" payload={{ requestId: r.id, status: "ORDERED" }} label="Ordered" tone="neutral" />}
                          {r.status === "ORDERED" && <SmallAction type="request.status" payload={{ requestId: r.id, status: "RECEIVED" }} label="Received" tone="neutral" />}
                          <SmallAction type="request.fulfill" payload={{ requestId: r.id }} label="Restocked" tone="success" />
                          <SmallAction type="request.status" payload={{ requestId: r.id, status: "CANCELLED" }} label="Cancel" tone="neutral" confirm="Cancel this request?" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="mb-2 mt-8 text-xl font-bold">Kanban cards ({cards.length})</h2>
      {cards.length === 0 ? (
        <Empty>No kanban cards yet. Create one for each high-use hardware or consumable item.</Empty>
      ) : (
        <form action="/kanban/print" target="_blank" className="overflow-x-auto rounded-xl bg-white">
          {user.perms.has("kanban.edit") && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-2">
              <button className="btn">Print checked cards</button>
              <a href="/kanban/print" target="_blank" className="btn-secondary">
                Print all cards
              </a>
              <span className="text-sm text-slate-500">Prints each card with its own design. Use Design to add a photo, colors and fields.</span>
            </div>
          )}
          <table className="table">
            <thead>
              <tr>
                {user.perms.has("kanban.edit") && <th />}
                <th>Item</th>
                <th>Location</th>
                <th>Per bin</th>
                <th>Source</th>
                <th>Bins</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c.id}>
                  {user.perms.has("kanban.edit") && (
                    <td>
                      <input type="checkbox" name="ids" value={c.id} aria-label={`Print ${c.item.name}`} className="h-5 w-5" />
                    </td>
                  )}
                  <td>
                    <b>{c.item.name}</b>
                    <div className="text-xs text-slate-500">{c.item.code}</div>
                    {liveSop(c.sop) && (
                      <Link href={`/sops/${c.sopId}`} className="text-sm text-raw underline">
                        📘 {c.sop?.title}
                      </Link>
                    )}
                  </td>
                  <td>
                    {c.location.code === UNSET_LOCATION_CODE ? <span className="text-slate-400">Not set</span> : c.location.code}
                    {c.locationNote && <div className="text-xs text-slate-500">{c.locationNote}</div>}
                  </td>
                  <td>
                    {fmtQty(c.binQty)} {c.item.uom}
                  </td>
                  <td>{c.source.toLowerCase().replace("_", " ")}</td>
                  <td className="space-x-1">
                    {c.bins.map((b) => (
                      <Link key={b.id} href={`/s/${binCodes.get(b.id) ?? ""}`}>
                        <Pill cls={b.status === "SIGNALED" ? "bg-red-100 text-hold" : "bg-green-100 text-green-800"}>
                          {b.label} {binCodes.get(b.id)}
                        </Pill>
                      </Link>
                    ))}
                  </td>
                  <td className="whitespace-nowrap">
                    {user.perms.has("kanban.edit") && (
                      <>
                        <Link href={`/kanban/${c.id}/design`} className="text-raw underline">
                          Design
                        </Link>
                        {" · "}
                        <Link href={`/kanban/${c.id}`} className="text-raw underline">
                          Edit
                        </Link>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </form>
      )}
      <p className="mt-2 text-sm text-slate-500">{num(cards.length) ? "Tap a bin code to open its scan page." : ""}</p>
    </Shell>
  );
}
