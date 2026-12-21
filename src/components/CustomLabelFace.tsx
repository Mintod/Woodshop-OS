"use client";
import { useLayoutEffect, useRef } from "react";
import { inkOn } from "@/lib/cardDesign";
import { LABEL_STOCKS, type CustomLabel, type LabelStock } from "@/lib/customLabel";

/** One free-text label at real size in inches, used by the maker's preview and the print sheet. */
export function CustomLabelFace({ label: l, stock }: { label: CustomLabel; stock: LabelStock }) {
  const { w, h } = LABEL_STOCKS[stock];
  const u = Math.min(h, w * 0.75); // type scale, so the tall thermal label doesn't get a giant strip
  const solid = l.look === "solid";
  const strip = l.look === "band";
  const ink = solid ? inkOn(l.color) : "#111111";
  const detail = l.detail.trim();
  const detailLines = Math.min(4, detail.split("\n").length + (detail.length > 45 ? 1 : 0));
  const cap = { L: 0.8, M: 0.36, S: 0.22 }[l.size] * u;
  const arrow = l.arrow === "none" ? null : (
    <svg viewBox="0 0 24 24" style={{ flex: "none", width: `${u * 0.42}in`, height: `${u * 0.42}in`, transform: `rotate(${{ right: 0, down: 90, left: 180, up: 270 }[l.arrow]}deg)` }}>
      <path d="M1 9h12V3l10 9-10 9v-6H1z" fill="currentColor" />
    </svg>
  );

  return (
    <div
      style={{
        width: `${w}in`,
        height: `${h}in`,
        boxSizing: "border-box",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        background: solid ? l.color : "#ffffff",
        color: ink,
        fontFamily: "Arial, Helvetica, sans-serif",
        textAlign: "center",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {strip && (
        <div style={{ flex: "none", height: `${u * 0.19}in`, background: l.color, color: inkOn(l.color), padding: `0 ${u * 0.06}in`, display: "flex" }}>
          <FitText text={l.band} cap={u * 0.125} weight={800} oneLine />
        </div>
      )}
      {!strip && l.band.trim() && (
        <div style={{ flex: "none", height: `${u * 0.17}in`, padding: `${u * 0.04}in ${u * 0.08}in 0`, display: "flex" }}>
          <FitText text={l.band} cap={u * 0.11} weight={800} oneLine />
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", gap: `${u * 0.05}in`, padding: `${u * 0.05}in ${u * 0.08}in` }}>
        {l.arrow === "left" && arrow}
        <div style={{ flex: 1, minWidth: 0, height: "100%", display: "flex", flexDirection: "column" }}>
          {l.main.trim() && <FitText text={l.main.trim()} cap={cap} weight={900} />}
          {detail && (
            <div style={{ flex: l.main.trim() ? "none" : 1, height: l.main.trim() ? `${u * 0.135 * detailLines}in` : undefined, minHeight: 0, display: "flex" }}>
              <FitText text={detail} cap={u * 0.115} weight={600} />
            </div>
          )}
        </div>
        {l.arrow !== "left" && arrow}
      </div>
    </div>
  );
}

/** Text at the largest size up to `cap` inches that fits its box. Wraps at spaces only, so codes like HW-A1 stay whole. */
function FitText({ text, cap, weight, oneLine }: { text: string; cap: number; weight: number; oneLine?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const b = box.current;
    const t = inner.current;
    if (!b || !t) return;
    const fits = (px: number) => {
      t.style.fontSize = `${px}px`;
      return t.offsetHeight <= b.clientHeight && t.scrollWidth <= b.clientWidth;
    };
    let hi = cap * 96;
    if (fits(hi)) return;
    let lo = 4;
    while (hi - lo > 0.5) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    t.style.fontSize = `${lo}px`;
  });
  return (
    <div ref={box} style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden", display: "flex", alignItems: "center", contain: "layout paint" }}>
      <div ref={inner} style={{ width: "100%", fontWeight: weight, lineHeight: 1.08, whiteSpace: oneLine ? "pre" : "pre-wrap" }}>
        {text.split(/(\s+)/).map((part, i) =>
          i % 2 ? (
            part
          ) : (
            <span key={i} style={{ whiteSpace: "nowrap" }}>
              {part}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
