import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { num } from "@/lib/numbers";
import { Shell, PageTitle } from "@/components/Shell";
import { StockForm } from "./StockForm";

const OPS = { take: "Take quantity", count: "Count", receive: "Receive", adjust: "Adjust stock", transfer: "Transfer" } as const;

export default async function StockPage({ params, searchParams }: { params: Promise<{ op: string }>; searchParams: Promise<{ item?: string; loc?: string }> }) {
  const { op } = await params;
  const sp = await searchParams;
  if (!(op in OPS)) notFound();
  const user = await requireUser(op === "take" ? "inventory.take" : "inventory.adjust");
  const locations = await db.location.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { code: "asc" } });
  const loc = locations.find((l) => l.id === sp.loc) ?? null;
  if (!loc) {
    return (
      <Shell user={user}>
        <PageTitle>{OPS[op as keyof typeof OPS]}</PageTitle>
        <p className="text-lg">Scan a bin, item or location label first.</p>
      </Shell>
    );
  }
  const item = sp.item ? await db.item.findUnique({ where: { id: sp.item } }) : null;
  const items = item
    ? [item]
    : await db.item.findMany({ where: { companyId: user.companyId, archivedAt: null }, orderBy: { name: "asc" } });
  const bal = item ? await db.stockBalance.findUnique({ where: { itemId_locationId: { itemId: item.id, locationId: loc.id } } }) : null;
  return (
    <Shell user={user}>
      <PageTitle sub={`${item ? item.name + " · " : ""}${loc.code}`}>{OPS[op as keyof typeof OPS]}</PageTitle>
      <StockForm
        op={op as keyof typeof OPS}
        itemId={item?.id ?? null}
        locationId={loc.id}
        items={items.map((i) => ({ id: i.id, label: `${i.name} (${i.code})` }))}
        locations={locations.map((l) => ({ id: l.id, label: `${l.code} · ${l.name}` }))}
        uom={item?.uom ?? ""}
        onHand={num(bal?.onHand)}
      />
    </Shell>
  );
}
