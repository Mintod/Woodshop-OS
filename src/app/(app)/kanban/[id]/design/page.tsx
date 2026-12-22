import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { designedCards } from "@/lib/cardPrint";
import { companyDefaultDesign } from "@/lib/cardDesign";
import { Shell, PageTitle } from "@/components/Shell";
import { DesignClient } from "./DesignClient";

/** Kanban card designer (KAN-9): style the printed card, add a photo, preview it at real size, then print or save as PDF. */
export default async function DesignCard({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("kanban.edit");
  const { id } = await params;
  const [card] = await designedCards(user.companyId, user.facilityId, [id]);
  if (!card) notFound();
  const [company, locations] = await Promise.all([
    db.company.findUniqueOrThrow({ where: { id: user.companyId } }),
    db.location.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { code: "asc" }, select: { code: true, name: true } }),
  ]);
  return (
    <Shell user={user} crumb={card.faces[0]?.itemName ?? "Card"}>
      <PageTitle sub="Change anything on the left; the preview shows the card at its printed size. Each bin gets its own QR, which opens the bin's page to reorder.">
        Design card: {card.faces[0]?.itemName ?? "kanban card"}
      </PageTitle>
      <DesignClient
        cardId={card.cardId} initial={card.design} companyDefault={companyDefaultDesign(company.settings)} faces={card.faces}
        canSetDefault={user.perms.has("settings.edit")}
        locationCode={card.locationCode}
        locationNote={card.locationNote}
        locations={locations}
      />
    </Shell>
  );
}
