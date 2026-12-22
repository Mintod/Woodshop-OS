import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtQty } from "@/lib/numbers";
import { qrFor } from "@/lib/qr";
import { suggestBinQty } from "@/lib/kanban";
import { Shell, PageTitle } from "@/components/Shell";
import { Pill } from "@/components/ui";
import { CardForm } from "../CardForm";
import { archiveCard } from "../actions";

export default async function EditCard({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser("kanban.edit");
  const { id } = await params;
  const { saved } = await searchParams;
  const card = await db.kanbanCard.findUnique({ where: { id }, include: { item: true, location: true, bins: { orderBy: { label: "asc" } } } });
  if (!card || card.facilityId !== user.facilityId) notFound();
  const codes = await qrFor(db, "KanbanBin", card.bins.map((b) => b.id));
  const sizing = await suggestBinQty(db, card.itemId, card.locationId, card.item.leadTimeDays ?? 1);
  return (
    <Shell user={user} crumb={card.item.name}>
      <PageTitle
        sub={`${card.location.code} · ${fmtQty(card.binQty)} ${card.item.uom} per bin`}
        actions={
          <>
            <Link className="btn" href={`/kanban/${card.id}/design`}>
              Design and print card
            </Link>
            <Link className="btn-secondary" href={`/labels/print?format=5163&type=BIN&ids=${card.bins.map((b) => b.id).join(",")}`} target="_blank">
              Print bin labels
            </Link>
          </>
        }
      >
        {card.item.name}
      </PageTitle>
      {saved && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Saved.</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        {card.bins.map((b) => (
          <Link key={b.id} href={`/s/${codes.get(b.id)}`}>
            <Pill cls={b.status === "SIGNALED" ? "bg-red-100 text-hold text-base" : "bg-green-100 text-green-800 text-base"}>
              Bin {b.label} · {codes.get(b.id)} · {b.status === "SIGNALED" ? "signaled" : "in use"}
            </Pill>
          </Link>
        ))}
      </div>
      <div className="card mb-4 max-w-2xl">
        <h2 className="font-bold">Bin size helper (KAN-8)</h2>
        <p className="text-slate-700">
          Last 90 days: about {sizing.dailyUsage.toFixed(2)} {card.item.uom}/day taken. With a {card.item.leadTimeDays ?? 1}-day lead time and 1.5× safety, a bin of{" "}
          <b>{sizing.suggested || "—"}</b> {card.item.uom} would cover the wait for a refill.
          {sizing.dailyUsage === 0 && " (Not enough usage logged yet: builders log usage with Take quantity.)"}
        </p>
      </div>
      <CardForm user={user} card={{ ...card, binQty: card.binQty.toString() }} />
      <form action={archiveCard} className="mt-6">
        <input type="hidden" name="id" value={card.id} />
        <button className="btn-secondary text-hold">Retire this card</button>
      </form>
    </Shell>
  );
}
