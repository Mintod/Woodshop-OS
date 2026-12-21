import { requireUser } from "@/lib/auth";
import { designedCards } from "@/lib/cardPrint";
import { binsToPrint, cardInches, sheetLayout, CARD_SIZES, type CardDesign, type CardFaceData } from "@/lib/cardDesign";
import { KanbanCardFace } from "@/components/KanbanCardFace";
import { PrintButton } from "@/app/labels/print/PrintButton";

/**
 * Print sheet for designed kanban cards (KAN-9). Letter mode tiles cards with cut lines
 * (2 × 4 cards line up with Avery 5163); "one per page" suits 4 × 6 thermal printers.
 * Export = the browser's Save as PDF.
 */
export default async function PrintKanbanCards({ searchParams }: { searchParams: Promise<{ ids?: string | string[]; sheet?: string }> }) {
  const user = await requireUser("kanban.edit");
  const sp = await searchParams;
  const ids = ([] as string[]).concat(sp.ids ?? []).flatMap((s) => s.split(",")).filter(Boolean);
  const single = sp.sheet === "single";
  const cards = await designedCards(user.companyId, user.facilityId, ids.length ? ids : null);

  // Cards of different sizes can't share a sheet: group by size + orientation.
  const groups = new Map<string, { design: CardDesign; items: { design: CardDesign; face: CardFaceData }[] }>();
  for (const c of cards)
    for (const face of binsToPrint(c.design, c.faces)) {
      const key = `${c.design.size}-${c.design.orientation}`;
      if (!groups.has(key)) groups.set(key, { design: c.design, items: [] });
      groups.get(key)!.items.push({ design: c.design, face });
    }
  const total = [...groups.values()].reduce((n, g) => n + g.items.length, 0);
  const qs = (sheet: string) => `?${ids.length ? `ids=${ids.join(",")}&` : ""}sheet=${sheet}`;
  const singleSize = groups.size === 1 ? cardInches([...groups.values()][0].design) : null;

  return (
    <div className="kanban-print">
      <style>{`
        @page { size: ${single && singleSize ? `${singleSize.w}in ${singleSize.h}in` : "letter"}; margin: 0; }
        * { box-sizing: border-box; }
        body { margin: 0 !important; background: #e2e8f0 !important; }
        .sheet { background: #fff; position: relative; margin: 16px auto; box-shadow: 0 1px 6px rgba(0,0,0,.2); page-break-after: always; break-after: page; overflow: hidden; }
        .sheet:last-of-type { page-break-after: auto; break-after: auto; }
        .cell { position: absolute; }
        .cut { outline: 1px dashed #94a3b8; outline-offset: 0; }
        .toolbar { position: sticky; top: 0; z-index: 10; padding: 12px; background: #f1f5f9; font-family: system-ui; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; border-bottom: 1px solid #cbd5e1; }
        .toolbar a.on { font-weight: 700; text-decoration: none; color: #111; }
        @media print {
          .toolbar { display: none; }
          body { background: #fff !important; }
          .sheet { margin: 0; box-shadow: none; }
        }
      `}</style>
      <div className="toolbar">
        <PrintButton />
        <span>
          {total} card{total === 1 ? "" : "s"} · print at <b>100% / actual size</b> on cardstock, or choose <b>Save as PDF</b> to export.
        </span>
        <span>
          <a href={qs("letter")} className={!single ? "on" : ""}>
            Letter sheets
          </a>{" "}
          ·{" "}
          <a href={qs("single")} className={single ? "on" : ""}>
            One card per page (thermal / card printer)
          </a>
        </span>
        <a href="/kanban">Back to kanban</a>
      </div>
      {total === 0 && <p style={{ padding: 24, fontFamily: "system-ui" }}>No cards to print.</p>}
      {[...groups.values()].map((g) => {
        const { w, h } = cardInches(g.design);
        if (single)
          return g.items.map((it, i) => (
            <div key={`${it.face.shortId}-${i}`} className="sheet" style={{ width: `${w}in`, height: `${h}in` }}>
              <KanbanCardFace design={it.design} data={it.face} />
            </div>
          ));
        const L = sheetLayout(g.design);
        const per = L.cols * L.rows;
        const pages: (typeof g.items)[] = [];
        for (let i = 0; i < g.items.length; i += per) pages.push(g.items.slice(i, i + per));
        return pages.map((pg, p) => (
          <div key={`${g.design.size}-${g.design.orientation}-${p}`} className="sheet" style={{ width: "8.5in", height: "11in" }} title={CARD_SIZES[g.design.size].label}>
            {pg.map((it, i) => {
              const col = i % L.cols;
              const row = Math.floor(i / L.cols);
              return (
                <div
                  key={`${it.face.shortId}-${i}`}
                  className={`cell${L.cutLines ? " cut" : ""}`}
                  style={{ left: `${L.left + col * (L.cellW + L.colGap)}in`, top: `${L.top + row * (L.cellH + L.rowGap)}in`, width: `${L.cellW}in`, height: `${L.cellH}in` }}
                >
                  <div style={L.rotate ? { transform: `translate(${h}in, 0) rotate(90deg)`, transformOrigin: "top left", width: `${w}in`, height: `${h}in` } : undefined}>
                    <KanbanCardFace design={it.design} data={it.face} />
                  </div>
                </div>
              );
            })}
          </div>
        ));
      })}
    </div>
  );
}
