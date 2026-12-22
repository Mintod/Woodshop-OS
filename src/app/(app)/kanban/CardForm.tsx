import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { saveCard } from "./actions";
import { PUBLISHED } from "@/lib/sop";
import { UNSET_LOCATION_CODE } from "@/lib/cardDesign";

type CardLike = { id: string; itemId: string; locationId: string; location?: { code: string } | null; locationNote: string | null; binQty: unknown; source: string; handlerGroupId: string | null; notes: string | null; sopId: string | null } | null;

export async function CardForm({ user, card, defaults }: { user: SessionUser; card: CardLike; defaults?: { itemId?: string; locationId?: string } }) {
  const [items, locations, groups, sops] = await Promise.all([
    db.item.findMany({ where: { companyId: user.companyId, archivedAt: null }, orderBy: { name: "asc" } }),
    db.location.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { code: "asc" } }),
    db.group.findMany({ where: { facilityId: user.facilityId }, orderBy: { name: "asc" } }),
    db.sop.findMany({
      // The linked one stays in the list even if it was made inactive, so saving the card doesn't drop it.
      where: { companyId: user.companyId, AND: [{ OR: [{ facilityId: user.facilityId }, { facilityId: null }] }, { OR: [{ archivedAt: null }, { id: card?.sopId ?? "" }] }] },
      include: PUBLISHED,
      orderBy: { title: "asc" },
    }),
  ]);
  const locCode = card?.location?.code ?? locations.find((l) => l.id === defaults?.locationId)?.code ?? "";
  return (
    <form action={saveCard} className="card grid max-w-2xl gap-4">
      {card && <input type="hidden" name="id" value={card.id} />}
      <div>
        <label className="label">Item</label>
        <select name="itemId" className="input" required defaultValue={card?.itemId ?? defaults?.itemId ?? ""}>
          <option value="">Pick item…</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} ({i.code})
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Location code</label>
          <input
            name="locationCode"
            className="input uppercase placeholder:normal-case"
            list="location-codes"
            autoComplete="off"
            placeholder="e.g. HW-A-3, or leave blank"
            defaultValue={locCode === UNSET_LOCATION_CODE ? "" : locCode}
          />
          <datalist id="location-codes">
            {locations.map((l) => (
              <option key={l.id} value={l.code}>
                {l.name}
              </option>
            ))}
          </datalist>
          <p className="mt-1 text-xs text-slate-500">Pick one or type a new code; new codes are created for you. Leave blank if the shelf isn&apos;t set up yet.</p>
        </div>
        <div>
          <label className="label">Where it is (printed on the card)</label>
          <input name="locationNote" className="input" maxLength={80} placeholder="e.g. Hardware shelf, 2nd row, left" defaultValue={card?.locationNote ?? ""} />
          <p className="mt-1 text-xs text-slate-500">Plain words for builders. Change it any time.</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label">Quantity per bin</label>
          <input name="binQty" type="number" step="any" min="0" className="input" required defaultValue={card ? String(card.binQty) : ""} />
        </div>
        <div>
          <label className="label">Refilled from</label>
          <select name="source" className="input" defaultValue={card?.source ?? "SUPPLIER"}>
            <option value="SUPPLIER">Supplier (order it)</option>
            <option value="STORES">Stores / overflow shelf</option>
            <option value="IN_HOUSE">Made in-house</option>
          </select>
        </div>
        {!card && (
          <div>
            <label className="label">Bins</label>
            <select name="binCount" className="input" defaultValue="2">
              <option value="2">2 (A and B)</option>
              <option value="3">3 (A, B, C)</option>
              <option value="1">1 (single bin)</option>
            </select>
          </div>
        )}
      </div>
      <div>
        <label className="label">Who refills it</label>
        <select name="handlerGroupId" className="input" defaultValue={card?.handlerGroupId ?? ""}>
          <option value="">Default (facility kanban group)</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="card-sop">
          SOP for this item (optional)
        </label>
        <select id="card-sop" name="sopId" className="input" defaultValue={card?.sopId ?? ""}>
          <option value="">None</option>
          {sops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
              {s.archivedAt ? " (inactive)" : s.versions.length ? "" : " (not published yet)"}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">Opens from the bin&apos;s QR code, for example how to order it or how to use it. Builders see it once it&apos;s published.</p>
      </div>
      <div>
        <label className="label">Notes</label>
        <input name="notes" className="input" defaultValue={card?.notes ?? ""} />
      </div>
      <button className="btn">{card ? "Save card" : "Create card and bins"}</button>
    </form>
  );
}
