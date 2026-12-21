"use client";
import { useEffect, useState } from "react";
import { CustomLabelFace } from "@/components/CustomLabelFace";
import { LABEL_STOCKS, loadSheet, sheetPages, type LabelSheet } from "@/lib/customLabel";
import { PrintButton } from "@/app/labels/print/PrintButton";

/** The sheet is in this browser's storage, so it can only be drawn after the page loads. */
export function PrintSheet() {
  const [sheet, setSheet] = useState<LabelSheet | null | undefined>(undefined);
  useEffect(() => setSheet(loadSheet()), []);
  if (sheet === undefined) return null;
  const pages = sheet ? sheetPages(sheet) : [];
  const f = LABEL_STOCKS[sheet?.stock ?? "5163"];
  const count = pages.flat().filter(Boolean).length;

  return (
    <div>
      <style>{`
        @page { size: ${f.page.w === 8.5 ? "letter" : `${f.page.w}in ${f.page.h}in`}; margin: 0; }
        body { margin: 0 !important; background: #e2e8f0 !important; }
        .sheet { background: #fff; position: relative; width: ${f.page.w}in; height: ${f.page.h}in; margin: 16px auto; box-shadow: 0 1px 6px rgba(0,0,0,.2); break-after: page; overflow: hidden; }
        .sheet:last-of-type { break-after: auto; }
        .spot { position: absolute; }
        .cut { outline: 1px dashed #94a3b8; }
        .toolbar { position: sticky; top: 0; z-index: 10; padding: 12px; background: #f1f5f9; font-family: system-ui; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; border-bottom: 1px solid #cbd5e1; }
        @media print {
          .toolbar { display: none; }
          body { background: #fff !important; }
          .sheet { margin: 0; box-shadow: none; }
        }
      `}</style>
      <div className="toolbar">
        {count > 0 && <PrintButton />}
        <span>
          {count} label{count === 1 ? "" : "s"} · {f.label} · print at <b>100% / actual size</b>, no margins. Choose <b>Save as PDF</b> to export.
        </span>
        <a href="/labels">Back to labels</a>
      </div>
      {count === 0 && <p style={{ padding: 24, fontFamily: "system-ui" }}>Nothing to print yet. Go back and type what the label should say.</p>}
      {pages.map((pg, p) => (
        <div key={p} className="sheet">
          {pg.map(
            (l, i) =>
              l && (
                <div
                  key={i}
                  className={`spot${sheet!.cutLines ? " cut" : ""}`}
                  style={{ left: `${f.left + (i % f.cols) * (f.w + f.colGap)}in`, top: `${f.top + Math.floor(i / f.cols) * (f.h + f.rowGap)}in` }}
                >
                  <CustomLabelFace label={l} stock={sheet!.stock} />
                </div>
              ),
          )}
        </div>
      ))}
    </div>
  );
}
