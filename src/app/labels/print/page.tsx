import type { QrType } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { labelData } from "@/lib/labels";
import { qrSvg } from "@/lib/qr";
import { PrintButton } from "./PrintButton";

/**
 * Screen 19: print-ready label sheets (QR-5). Avery 5163 (2x4 in, 10/sheet),
 * Avery 5161 (1x4 in, 20/sheet) and 4x6 thermal. Print at 100% scale ("actual size").
 */
const FORMATS = {
  "5163": { w: 4, h: 2, cols: 2, rows: 5, top: 0.5, left: 0.156, gap: 0.1875, page: "letter" },
  "5161": { w: 4, h: 1, cols: 2, rows: 10, top: 0.5, left: 0.156, gap: 0.1875, page: "letter" },
  "4x6": { w: 4, h: 6, cols: 1, rows: 1, top: 0, left: 0, gap: 0, page: "4in 6in" },
} as const;

export default async function PrintLabels({ searchParams }: { searchParams: Promise<{ type?: string; ids?: string; prefix?: string; format?: string; skip?: string }> }) {
  const user = await requireUser("labels.print");
  const sp = await searchParams;
  const type = (sp.type ?? "BIN") as QrType;
  const fmtKey = (sp.format && sp.format in FORMATS ? sp.format : "5163") as keyof typeof FORMATS;
  const f = FORMATS[fmtKey];
  const ids = sp.ids ? sp.ids.split(",").filter(Boolean) : null;
  const labels = await labelData(user.companyId, user.facilityId, type, ids, sp.prefix || null);
  const svgs = await Promise.all(labels.map((l) => qrSvg(l.shortId)));
  const skip = Math.max(0, Math.min(Number(sp.skip ?? 0) || 0, f.cols * f.rows - 1)); // reuse a partly used sheet
  const cells: (number | null)[] = [...Array(skip).fill(null), ...labels.map((_, i) => i)];
  const perPage = f.cols * f.rows;
  const pages: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += perPage) pages.push(cells.slice(i, i + perPage));
  const small = f.h <= 1;

  return (
    <div className="label-print">
        <style>{`
          @page { size: ${f.page}; margin: 0; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body { margin: 0 !important; background: #fff !important; }
          .label-print { font-family: Arial, Helvetica, sans-serif; color: #111; }
          .sheet { width: ${f.page === "letter" ? "8.5in" : "4in"}; height: ${f.page === "letter" ? "11in" : "6in"}; padding: ${f.top}in 0 0 ${f.left}in; page-break-after: always; display: grid;
            grid-template-columns: repeat(${f.cols}, ${f.w}in); grid-auto-rows: ${f.h}in; column-gap: ${f.gap}in; }
          .lab { width: ${f.w}in; height: ${f.h}in; overflow: hidden; display: flex; flex-direction: column; }
          .band { color: #fff; font-weight: 800; font-size: ${small ? 7 : 9}pt; letter-spacing: .04em; padding: 1px 6px; white-space: nowrap; overflow: hidden; }
          .body { flex: 1; display: flex; gap: 6px; padding: ${small ? "2px 6px" : "4px 6px"}; min-height: 0; }
          .qr { height: 100%; aspect-ratio: 1; flex: none; }
          .qr svg { width: 100%; height: 100%; }
          .txt { min-width: 0; display: flex; flex-direction: column; justify-content: center; }
          .title { font-weight: 800; font-size: ${small ? 11 : fmtKey === "4x6" ? 22 : 14}pt; line-height: 1.05; }
          .big { font-weight: 900; font-size: ${small ? 12 : fmtKey === "4x6" ? 40 : 22}pt; }
          .line { font-size: ${small ? 7 : fmtKey === "4x6" ? 12 : 8.5}pt; line-height: 1.2; }
          .id { font-family: "Courier New", monospace; font-weight: 700; font-size: ${small ? 8 : fmtKey === "4x6" ? 16 : 10}pt; }
          ${fmtKey === "4x6" ? ".body{flex-direction:column;align-items:center;text-align:center}.qr{height:auto;width:3in}" : ""}
          .toolbar { padding: 12px; background: #f1f5f9; font-family: system-ui; display: flex; gap: 12px; align-items: center; }
          @media print { .toolbar { display: none; } }
        `}</style>
        <div className="toolbar">
          <PrintButton />
          <span>
            {labels.length} label{labels.length === 1 ? "" : "s"} · Avery {fmtKey} · print at <b>100% / actual size</b>, no margins.
          </span>
          <a href="/labels">Back</a>
        </div>
        {pages.map((pg, p) => (
          <div key={p} className="sheet">
            {pg.map((idx, i) =>
              idx === null ? (
                <div key={i} className="lab" />
              ) : (
                <div key={i} className="lab">
                  <div className="band" style={{ background: labels[idx].color }}>
                    {labels[idx].band}
                  </div>
                  <div className="body">
                    <div className="qr" dangerouslySetInnerHTML={{ __html: svgs[idx] }} />
                    <div className="txt">
                      {labels[idx].big && <div className="big">{labels[idx].big}</div>}
                      <div className="title">{labels[idx].title}</div>
                      {labels[idx].lines.slice(0, small ? 1 : 4).map((l, j) => (
                        <div key={j} className="line">
                          {l}
                        </div>
                      ))}
                      <div className="id">{labels[idx].shortId}</div>
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        ))}
    </div>
  );
}
