"use client";
import { useEffect, useRef, useState } from "react";
import { CustomLabelFace } from "@/components/CustomLabelFace";
import { CARD_COLORS } from "@/lib/cardDesign";
import { ARROWS, BLANK_LABEL, LABEL_PRESETS, LABEL_STOCKS, MAX_LABELS, NEW_SHEET, isBlank, loadSheet, runOf, sheetPages, storeSheet, usableSkip, type Arrow, type CustomLabel, type LabelSheet, type LabelStock } from "@/lib/customLabel";

const choice = (on: boolean) => `rounded-lg border-2 px-3 py-2 font-semibold ${on ? "border-raw bg-blue-50" : "border-slate-200"}`;

/** Type what a label should say, see it live, and print a sheet. The sheet is remembered on this device. */
export function LabelMaker() {
  const [sheet, setSheet] = useState<LabelSheet>(NEW_SHEET);
  const [at, setAt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [stored, setStored] = useState(true);
  const [run, setRun] = useState({ text: "", from: "1", to: "6" });

  useEffect(() => {
    const s = loadSheet();
    if (s) setSheet(s);
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) setStored(storeSheet(sheet));
  }, [sheet, loaded]);

  const label = sheet.labels[at];
  const stock = LABEL_STOCKS[sheet.stock];
  const spots = stock.cols * stock.rows;
  const pages = sheetPages(sheet);
  const wanted = sheet.labels.filter((l) => !isBlank(l)).reduce((n, l) => n + l.copies, 0);
  const full = sheet.labels.length >= MAX_LABELS;

  const edit = (patch: Partial<CustomLabel>) => setSheet((s) => ({ ...s, labels: s.labels.map((l, i) => (i === at ? { ...l, ...patch } : l)) }));

  function add(copy: boolean) {
    setSheet((s) => ({ ...s, labels: [...s.labels, copy ? { ...label } : { ...label, main: "", detail: "", copies: 1 }] }));
    setAt(sheet.labels.length);
  }

  function remove() {
    const left = sheet.labels.filter((_, i) => i !== at);
    setSheet((s) => ({ ...s, labels: left.length ? left : [BLANK_LABEL] }));
    setAt(Math.max(0, Math.min(at, left.length - 1)));
  }

  const values = runOf(run.from, run.to);
  const kept = isBlank(label) ? sheet.labels.filter((_, i) => i !== at) : sheet.labels;
  const runFits = !!values && kept.length + values.length <= MAX_LABELS;
  function addRun() {
    if (!values || !runFits) return;
    setSheet((s) => ({ ...s, labels: [...kept, ...values.map((v) => ({ ...label, main: `${run.text}${v}`, detail: "", copies: 1 }))] }));
    setAt(kept.length);
  }

  return (
    <div className="flex flex-col gap-4 lg:grid lg:gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <section className="card order-2 space-y-3 lg:order-none">
          <h2 className="font-bold">What it says</h2>
          <div>
            <label className="label" htmlFor="lm-main">Big text</label>
            <textarea id="lm-main" className="input py-2" rows={2} maxLength={120} placeholder="e.g. Drawer slides" value={label.main} onChange={(e) => edit({ main: e.target.value })} />
            <p className="mt-1 text-xs text-slate-500">Sizes itself to fill the label.</p>
          </div>
          <div>
            <label className="label" htmlFor="lm-detail">Smaller text (optional)</label>
            <textarea id="lm-detail" className="input py-2" rows={2} maxLength={200} placeholder={'e.g. 18" soft close, left side'} value={label.detail} onChange={(e) => edit({ detail: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="lm-band">Top strip (optional)</label>
            <input id="lm-band" className="input" maxLength={60} placeholder="e.g. HARDWARE" value={label.band} onChange={(e) => edit({ band: e.target.value })} />
          </div>
        </section>

        <section className="card order-4 space-y-3 lg:order-none">
          <h2 className="font-bold">How it looks</h2>
          <div>
            <span className="label">Start from</span>
            <div className="flex flex-wrap gap-2">
              {LABEL_PRESETS.map((p) => (
                <button key={p.name} type="button" onClick={() => edit(p.style)} className="flex min-h-[44px] items-center gap-2 rounded-lg border-2 border-slate-200 px-3 text-sm font-semibold">
                  <span className="h-3 w-3 rounded-full" style={{ background: p.style.look === "plain" ? "#fff" : p.style.color, outline: "1px solid #94a3b8" }} />
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Style</span>
            <div className="flex gap-2">
              {(
                [
                  ["band", "Color strip"],
                  ["solid", "Full color"],
                  ["plain", "No color"],
                ] as const
              ).map(([k, name]) => (
                <button key={k} type="button" aria-pressed={label.look === k} onClick={() => edit({ look: k })} className={`flex-1 ${choice(label.look === k)}`}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          {label.look !== "plain" && (
            <div>
              <span className="label">Color</span>
              <div className="flex flex-wrap items-center gap-2">
                {CARD_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    aria-label={c.name}
                    onClick={() => edit({ color: c.hex })}
                    className={`h-11 w-11 rounded-full border-4 ${label.color === c.hex ? "border-slate-900" : "border-white shadow"}`}
                    style={{ background: c.hex }}
                  />
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-500">{CARD_COLORS.find((c) => c.hex === label.color)?.name}</p>
            </div>
          )}
          <div>
            <span className="label">Arrow</span>
            <div className="flex gap-2">
              {(Object.keys(ARROWS) as Arrow[]).map((a) => (
                <button key={a} type="button" aria-label={a === "none" ? "No arrow" : `Arrow ${a}`} aria-pressed={label.arrow === a} onClick={() => edit({ arrow: a })} className={`flex-1 ${choice(label.arrow === a)}`}>
                  {ARROWS[a]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Biggest text size</span>
            <div className="flex gap-2">
              {(["L", "M", "S"] as const).map((z) => (
                <button key={z} type="button" aria-pressed={label.size === z} onClick={() => edit({ size: z })} className={`flex-1 ${choice(label.size === z)}`}>
                  {{ L: "Fill label", M: "Medium", S: "Small" }[z]}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="card order-5 space-y-3 lg:order-none">
          <h2 className="font-bold">Make a numbered set</h2>
          <p className="text-sm text-slate-600">For a row of shelves or bins. Uses the look of the label you&apos;re on.</p>
          <div>
            <label className="label" htmlFor="lm-run">Text before the number</label>
            <input id="lm-run" className="input" maxLength={100} placeholder="e.g. Shelf A-" value={run.text} onChange={(e) => setRun({ ...run, text: e.target.value })} />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="label" htmlFor="lm-from">From</label>
              <input id="lm-from" className="input" maxLength={5} value={run.from} onChange={(e) => setRun({ ...run, from: e.target.value })} />
            </div>
            <div className="flex-1">
              <label className="label" htmlFor="lm-to">To</label>
              <input id="lm-to" className="input" maxLength={5} value={run.to} onChange={(e) => setRun({ ...run, to: e.target.value })} />
            </div>
            <button type="button" className="btn-secondary" disabled={!runFits} onClick={addRun}>
              {values ? `Add ${values.length}` : "Add"}
            </button>
          </div>
          <p className="text-xs text-slate-500">{!values ? "Use numbers going up (1 to 6, or 01 to 12) or capital letters (A to F)." : !runFits ? `A sheet holds up to ${MAX_LABELS} labels.` : `${run.text}${values[0]} to ${run.text}${values[values.length - 1]}`}</p>
        </section>
      </div>

      <div className="contents lg:sticky lg:top-4 lg:flex lg:flex-col lg:gap-4 lg:self-start">
        <Preview label={label} stock={sheet.stock} />

        <section className="card order-3 space-y-3 lg:order-none">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-bold">
              Label {at + 1} of {sheet.labels.length}
            </h2>
            <label className="flex items-center gap-2 font-semibold">
              Copies
              <NumberBox value={label.copies} min={1} max={100} onChange={(copies) => edit({ copies })} />
            </label>
          </div>
          <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
            {sheet.labels.map((l, i) => (
              <button key={i} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={`min-h-[44px] max-w-[14rem] truncate text-sm ${choice(i === at)}`}>
                {l.main.trim() || l.detail.trim() || "(blank)"}
                {l.copies > 1 && ` ×${l.copies}`}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" disabled={full} onClick={() => add(false)}>
              + Another label
            </button>
            <button type="button" className="btn-secondary" disabled={full} onClick={() => add(true)}>
              Duplicate
            </button>
            <button type="button" className="btn-secondary" onClick={remove}>
              Remove
            </button>
            {sheet.labels.length > 1 && (
              <button
                type="button"
                className="min-h-[44px] px-2 text-sm text-hold underline"
                onClick={() => {
                  setSheet((s) => ({ ...s, labels: [BLANK_LABEL] }));
                  setAt(0);
                }}
              >
                Clear all
              </button>
            )}
          </div>
        </section>

        <section className="card order-6 space-y-3 lg:order-none">
          <div>
            <label className="label" htmlFor="lm-stock">Label size</label>
            <select
              id="lm-stock"
              className="input"
              value={sheet.stock}
              onChange={(e) => {
                const stock = e.target.value as LabelStock;
                setSheet((s) => ({ ...s, stock, cutLines: stock === "sign" }));
              }}
            >
              {Object.entries(LABEL_STOCKS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          {spots > 1 && (
            <label className="flex items-center gap-2">
              <NumberBox value={usableSkip(sheet)} min={0} max={spots - 1} onChange={(skip) => setSheet((s) => ({ ...s, skip }))} />
              label spots already used on the first sheet
            </label>
          )}
          <label className="flex min-h-[44px] items-center gap-2">
            <input type="checkbox" className="h-5 w-5" checked={sheet.cutLines} onChange={(e) => setSheet((s) => ({ ...s, cutLines: e.target.checked }))} />
            Print cut lines (for plain paper)
          </label>
          {wanted > MAX_LABELS && <p className="text-hold">Only the first {MAX_LABELS} labels will print. Print the rest as a second batch.</p>}
          {!stored && <p className="text-hold">This browser is blocking storage, so labels can&apos;t be sent to the print page. Turn off private browsing and try again.</p>}
          {pages.length > 0 && stored ? (
            <a href="/labels/custom/print" target="_blank" className="btn w-full">
              Print {Math.min(wanted, MAX_LABELS)} label{wanted === 1 ? "" : "s"} ({pages.length} sheet{pages.length === 1 ? "" : "s"})
            </a>
          ) : (
            <button type="button" className="btn w-full" disabled>
              Print
            </button>
          )}
          <p className="text-xs text-slate-500">Opens a print page. Print at 100% / actual size, or choose Save as PDF. Your labels stay here on this device until you clear them.</p>
        </section>
      </div>
    </div>
  );
}

/** Number input that can be emptied while typing; out-of-range values snap back when you leave it. */
function NumberBox({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (s: string) => Math.max(min, Math.min(max, Math.round(Number(s)) || min));
  return (
    <input
      type="number"
      inputMode="numeric"
      className="input !w-20"
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        if (e.target.value) onChange(clamp(e.target.value));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

/** Real-size label scaled to the column. */
function Preview({ label, stock }: { label: CustomLabel; stock: LabelStock }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const { w, h } = LABEL_STOCKS[stock];
  const scale = Math.min(1.5, width / (w * 96), 360 / (h * 96));
  return (
    <div ref={ref} className="order-1 lg:order-none">
      <div style={{ width: w * 96 * scale, height: h * 96 * scale }} className="mx-auto overflow-hidden rounded-md shadow-lg ring-1 ring-slate-300">
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: `${w}in`, height: `${h}in` }}>
          <CustomLabelFace label={isBlank(label) ? { ...label, main: "Your text" } : label} stock={stock} />
        </div>
      </div>
    </div>
  );
}
