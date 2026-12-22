import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtQty, num } from "@/lib/numbers";
import { qrFor } from "@/lib/qr";
import { Shell, PageTitle } from "@/components/Shell";
import { ago } from "@/components/ui";
import { ItemForm } from "../ItemForm";
import { saveItemLocation, archiveItem } from "../actions";

/** Screen 9: item detail with stock by location, min/max, and the transaction ledger. */
export default async function ItemDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser("inventory.view");
  const { id } = await params;
  const { saved } = await searchParams;
  const item = await db.item.findUnique({ where: { id } });
  if (!item || item.companyId !== user.companyId) notFound();
  const [ils, balances, txns, locations, cards] = await Promise.all([
    db.itemLocation.findMany({ where: { itemId: id, facilityId: user.facilityId }, include: { location: true } }),
    db.stockBalance.findMany({ where: { itemId: id, facilityId: user.facilityId }, include: { location: true } }),
    db.inventoryTransaction.findMany({ where: { itemId: id, facilityId: user.facilityId }, include: { location: true }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.location.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { code: "asc" } }),
    db.kanbanCard.findMany({ where: { itemId: id, facilityId: user.facilityId, archivedAt: null }, include: { location: true } }),
  ]);
  const users = new Map((await db.user.findMany({ where: { id: { in: txns.map((t) => t.userId).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  const qr = (await qrFor(db, "Item", [id])).get(id);
  const rows = new Map<string, { code: string; locId: string; onHand: number; min: string; max: string; reorder: string }>();
  for (const il of ils) rows.set(il.locationId, { code: il.location.code, locId: il.locationId, onHand: 0, min: il.minQty?.toString() ?? "", max: il.maxQty?.toString() ?? "", reorder: il.reorderQty?.toString() ?? "" });
  for (const b of balances) {
    const r = rows.get(b.locationId) ?? { code: b.location.code, locId: b.locationId, onHand: 0, min: "", max: "", reorder: "" };
    r.onHand = num(b.onHand);
    rows.set(b.locationId, r);
  }
  const edit = user.perms.has("inventory.edit");
  return (
    <Shell user={user} crumb={item.name}>
      <PageTitle
        sub={`${item.code} · ${item.category}${qr ? ` · label ${qr}` : ""}`}
        actions={
          <>
            {user.perms.has("kanban.edit") && (
              <Link className="btn-secondary" href={`/kanban/new?item=${item.id}`}>
                Make kanban card
              </Link>
            )}
            {qr && user.perms.has("labels.print") && (
              <Link className="btn-secondary" target="_blank" href={`/labels/print?format=5163&type=ITM&ids=${item.id}`}>
                Print item label
              </Link>
            )}
          </>
        }
      >
        {item.name}
      </PageTitle>
      {saved && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Saved.</p>}
      <h2 className="mb-2 text-xl font-bold">Stock in this facility</h2>
      <div className="mb-6 overflow-x-auto rounded-xl bg-white">
        <table className="table">
          <thead>
            <tr>
              <th>Location</th>
              <th className="text-right">On hand</th>
              <th>Min</th>
              <th>Max</th>
              <th>Reorder qty</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {[...rows.values()].map((r) => (
              <tr key={r.locId}>
                <td className="font-semibold">{r.code}</td>
                <td className="text-right tabular-nums">
                  {fmtQty(r.onHand)} {item.uom}
                </td>
                {edit ? (
                  <td colSpan={4}>
                    <form action={saveItemLocation} className="flex flex-wrap gap-1">
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="locationId" value={r.locId} />
                      <input name="minQty" placeholder="min" defaultValue={r.min} className="input w-20" />
                      <input name="maxQty" placeholder="max" defaultValue={r.max} className="input w-20" />
                      <input name="reorderQty" placeholder="reorder" defaultValue={r.reorder} className="input w-24" />
                      <button className="btn-secondary">Save</button>
                      {user.perms.has("inventory.adjust") && (
                        <>
                          <Link href={`/stock/count?item=${item.id}&loc=${r.locId}`} className="btn-secondary">
                            Count
                          </Link>
                          <Link href={`/stock/transfer?item=${item.id}&loc=${r.locId}`} className="btn-secondary">
                            Transfer
                          </Link>
                          <Link href={`/stock/adjust?item=${item.id}&loc=${r.locId}`} className="btn-secondary">
                            Adjust
                          </Link>
                        </>
                      )}
                    </form>
                  </td>
                ) : (
                  <>
                    <td>{r.min}</td>
                    <td>{r.max}</td>
                    <td>{r.reorder}</td>
                    <td />
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {edit && (
          <form action={saveItemLocation} className="flex flex-wrap items-end gap-2 border-t p-3">
            <input type="hidden" name="itemId" value={item.id} />
            <div>
              <label className="label">Stock at another location</label>
              <select name="locationId" className="input w-64" required>
                <option value="">Pick location…</option>
                {locations.filter((l) => !rows.has(l.id)).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} · {l.name}
                  </option>
                ))}
              </select>
            </div>
            <input name="minQty" placeholder="min" className="input w-20" />
            <input name="maxQty" placeholder="max" className="input w-20" />
            <button className="btn">Add</button>
          </form>
        )}
      </div>
      {cards.length > 0 && (
        <p className="mb-6">
          Kanban:{" "}
          {cards.map((c) => (
            <Link key={c.id} href={`/kanban/${c.id}`} className="mr-3 text-raw underline">
              card at {c.location.code}
            </Link>
          ))}
        </p>
      )}
      <h2 className="mb-2 text-xl font-bold">Transactions</h2>
      <div className="mb-8 overflow-x-auto rounded-xl bg-white">
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Type</th>
              <th>Location</th>
              <th className="text-right">Qty</th>
              <th>Who</th>
              <th>Job / note</th>
            </tr>
          </thead>
          <tbody>
            {txns.map((t) => (
              <tr key={t.id}>
                <td title={t.createdAt.toISOString()}>{ago(t.createdAt)}</td>
                <td>{t.type.toLowerCase().replace("_", " ")}</td>
                <td>{t.location.code}</td>
                <td className={`text-right tabular-nums ${num(t.qtyDelta) < 0 ? "text-hold" : "text-green-700"}`}>
                  {num(t.qtyDelta) > 0 ? "+" : ""}
                  {fmtQty(t.qtyDelta)}
                </td>
                <td>{t.userId ? users.get(t.userId) : ""}</td>
                <td className="text-xs">{[t.jobRef, t.note].filter(Boolean).join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <>
          <h2 className="mb-2 text-xl font-bold">Item details</h2>
          <ItemForm user={user} item={item} />
          <form action={archiveItem} className="mt-4">
            <input type="hidden" name="id" value={item.id} />
            <button className="btn-secondary text-hold">Archive item</button>
          </form>
        </>
      )}
    </Shell>
  );
}
