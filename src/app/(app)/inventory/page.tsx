import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtQty, num } from "@/lib/numbers";
import { Shell, PageTitle } from "@/components/Shell";
import { ExportLink } from "@/components/ExportLink";
import { Empty, Pill } from "@/components/ui";
import { CATEGORIES } from "@/lib/constants";


/** Screen 9: item list (company catalog, on-hand in this facility). */
export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; low?: string }> }) {
  const user = await requireUser("inventory.view");
  const sp = await searchParams;
  const items = await db.item.findMany({
    where: {
      companyId: user.companyId,
      archivedAt: null,
      ...(sp.category ? { category: sp.category } : {}),
      ...(sp.q ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { code: { contains: sp.q, mode: "insensitive" } }] } : {}),
    },
    include: {
      balances: { where: { facilityId: user.facilityId } },
      locations: { where: { facilityId: user.facilityId }, include: { location: true } },
      defaultSupplier: true,
    },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  const rows = items.map((i) => {
    const onHand = i.balances.reduce((s, b) => s + num(b.onHand), 0);
    const low = i.locations.some((l) => l.minQty !== null && num(i.balances.find((b) => b.locationId === l.locationId)?.onHand) <= num(l.minQty));
    return { i, onHand, low };
  });
  const shown = sp.low ? rows.filter((r) => r.low) : rows;
  return (
    <Shell user={user}>
      <PageTitle
        sub={`${items.length} items in the catalog`}
        actions={
          <>
            {user.perms.has("inventory.edit") && (
              <>
                <Link href="/inventory/new" className="btn">
                  New item
                </Link>
                <Link href="/import" className="btn-secondary">
                  Import CSV
                </Link>
              </>
            )}
            <ExportLink user={user} kind="inventory" />
          </>
        }
      >
        Inventory
      </PageTitle>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name or code" className="input w-64" />
        <select name="category" defaultValue={sp.category ?? ""} className="input w-auto">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="low" defaultChecked={!!sp.low} /> Low only
        </label>
        <button className="btn-secondary">Filter</button>
      </form>
      {shown.length === 0 ? (
        <Empty>No items match.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Item</th>
                <th>Category</th>
                <th>Stocking</th>
                <th>Locations</th>
                <th className="text-right">On hand</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ i, onHand, low }) => (
                <tr key={i.id}>
                  <td className="font-mono text-xs">{i.code}</td>
                  <td>
                    <Link href={`/inventory/${i.id}`} className="font-semibold text-raw hover:underline">
                      {i.name}
                    </Link>
                    {i.defaultSupplier && <div className="text-xs text-slate-500">{i.defaultSupplier.name}</div>}
                  </td>
                  <td>{i.category}</td>
                  <td className="text-xs">{i.stockingType.replace("_", "/").toLowerCase()}</td>
                  <td className="text-xs">{i.locations.map((l) => l.location.code).join(", ")}</td>
                  <td className="text-right tabular-nums">
                    {fmtQty(onHand)} {i.uom} {low && <Pill cls="bg-red-100 text-hold">Low</Pill>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
