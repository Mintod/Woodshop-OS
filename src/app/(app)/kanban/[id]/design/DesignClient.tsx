"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { KanbanCardFace } from "@/components/KanbanCardFace";
import { CARD_COLORS, CARD_FIELDS, CARD_SIZES, UNSET_LOCATION_CODE, binsToPrint, cardInches, locationText, type CardDesign, type CardFaceData, type CardField, type CardSize } from "@/lib/cardDesign";
import { fileToDataUrl, uploadPhoto } from "@/lib/client/image";
import { saveCardDesign } from "./actions";

export function DesignClient({
  cardId,
  initial,
  companyDefault,
  faces,
  canSetDefault,
  locationCode,
  locationNote,
  locations,
}: {
  cardId: string;
  initial: CardDesign;
  companyDefault: CardDesign;
  faces: CardFaceData[];
  canSetDefault: boolean;
  locationCode: string;
  locationNote: string;
  locations: { code: string; name: string }[];
}) {
  const [locCode, setLocCode] = useState(locationCode === UNSET_LOCATION_CODE ? "" : locationCode);
  const [locNote, setLocNote] = useState(locationNote);
  const [d, setD] = useState<CardDesign>(initial);
  const [bin, setBin] = useState(0);
  const [localPhoto, setLocalPhoto] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [makeDefault, setMakeDefault] = useState(false);
  const [applyToAll, setApplyToAll] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof CardDesign>(k: K, v: CardDesign[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setMsg(null);
  };
  const rawFace = faces[Math.min(bin, faces.length - 1)];
  const face = rawFace && { ...rawFace, values: { ...rawFace.values, location: locationText(locCode.trim().toUpperCase() || UNSET_LOCATION_CODE, locNote) } };
  const hasItemPhoto = !!faces[0]?.itemPhotoId;
  const printed = binsToPrint(d, faces).length;

  async function onPhoto(file: File) {
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file, 1000, 0.85);
      setLocalPhoto(dataUrl);
      const id = await uploadPhoto(dataUrl, "KanbanCard", cardId);
      if (!id) throw new Error();
      setD((x) => ({ ...x, photo: "custom", photoId: id }));
    } catch {
      setMsg({ ok: false, text: "The photo didn't upload. Try again." });
      setLocalPhoto(null);
    } finally {
      setUploading(false);
    }
  }

  function save(thenPrint: boolean) {
    start(async () => {
      const r = await saveCardDesign(cardId, d, { makeDefault, applyToAll }, { locationCode: locCode, locationNote: locNote });
      if (!r.ok) return setMsg({ ok: false, text: r.message });
      setMsg({ ok: true, text: applyToAll ? "Saved, and applied to every card in this facility." : makeDefault ? "Saved, and set as the default for new cards." : "Saved." });
      setMakeDefault(false);
      setApplyToAll(false);
      if (thenPrint) window.open(`/kanban/print?ids=${cardId}`, "_blank");
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
      <div className="space-y-4">
        <section className="card space-y-3">
          <h2 className="font-bold">Size and color</h2>
          <div>
            <label className="label">Card size</label>
            <select className="input" value={d.size} onChange={(e) => set("size", e.target.value as CardSize)}>
              {Object.entries(CARD_SIZES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            {(["landscape", "portrait"] as const).map((o) => (
              <button key={o} type="button" onClick={() => set("orientation", o)} className={`flex-1 rounded-lg border-2 px-3 py-2 font-semibold ${d.orientation === o ? "border-raw bg-blue-50" : "border-slate-200"}`}>
                {o === "landscape" ? "▭ Wide" : "▯ Tall"}
              </button>
            ))}
          </div>
          <div>
            <label className="label">Color band</label>
            <div className="flex flex-wrap items-center gap-2">
              {CARD_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  aria-label={c.name}
                  onClick={() => set("color", c.hex)}
                  className={`h-9 w-9 rounded-full border-4 ${d.color.toLowerCase() === c.hex ? "border-slate-900" : "border-white shadow"}`}
                  style={{ background: c.hex }}
                />
              ))}
              <label className="flex items-center gap-1 text-sm text-slate-600">
                <input type="color" value={d.color} onChange={(e) => set("color", e.target.value)} className="h-9 w-10 cursor-pointer" />
                Custom
              </label>
            </div>
            <p className="mt-1 text-xs text-slate-500">{CARD_COLORS.find((c) => c.hex === d.color.toLowerCase())?.name ?? "Custom color"}</p>
          </div>
          <div>
            <label className="label">Band text</label>
            <input className="input" maxLength={60} value={d.bandText} onChange={(e) => set("bandText", e.target.value)} />
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-bold">Location</h2>
          <div>
            <label className="label">Where it is (printed on the card)</label>
            <input className="input" maxLength={80} placeholder="e.g. Hardware shelf, 2nd row, left" value={locNote} onChange={(e) => (setLocNote(e.target.value), setMsg(null))} />
          </div>
          <div>
            <label className="label">Location code (optional)</label>
            <input
              className="input uppercase placeholder:normal-case"
              list="design-location-codes"
              autoComplete="off"
              placeholder="Blank = not set yet"
              value={locCode}
              onChange={(e) => (setLocCode(e.target.value), setMsg(null))}
            />
            <datalist id="design-location-codes">
              {locations
                .filter((l) => l.code !== UNSET_LOCATION_CODE)
                .map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
            </datalist>
            <p className="mt-1 text-xs text-slate-500">Pick a shelf code or type a new one once the shelf is labeled. The card shows the &quot;where it is&quot; words if you fill them in, otherwise the code.</p>
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-bold">Words</h2>
          <div>
            <label className="label">Title</label>
            <input className="input" maxLength={80} placeholder={faces[0]?.itemName} value={d.title} onChange={(e) => set("title", e.target.value)} />
            <p className="mt-1 text-xs text-slate-500">Leave blank to use the item name.</p>
          </div>
          <div>
            <label className="label">Size / spec line</label>
            <input className="input" maxLength={120} placeholder='e.g. #8 x 1-1/4" pan head, zinc' value={d.subtitle} onChange={(e) => set("subtitle", e.target.value)} />
          </div>
          <div>
            <label className="label">Show on the card</label>
            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(CARD_FIELDS) as CardField[]).map((f) => {
                const empty = !face?.values[f];
                return (
                  <label key={f} className={`flex items-center gap-2 ${empty ? "text-slate-400" : ""}`} title={empty ? "Blank for this item, so it won't print" : undefined}>
                    <input
                      type="checkbox"
                      checked={d.fields.includes(f)}
                      onChange={(e) =>
                        set(
                          "fields",
                          (Object.keys(CARD_FIELDS) as CardField[]).filter((k) => (k === f ? e.target.checked : d.fields.includes(k))),
                        )
                      }
                    />
                    {CARD_FIELDS[f]}
                  </label>
                );
              })}
            </div>
            <p className="mt-1 text-xs text-slate-500">Grey ones are blank for this item. Fill them in on the item record or the card.</p>
          </div>
          <div>
            <label className="label">Extra line</label>
            <input className="input" maxLength={120} placeholder="e.g. Order in boxes of 1,000" value={d.extra} onChange={(e) => set("extra", e.target.value)} />
          </div>
          <div>
            <label className="label">Instructions</label>
            <textarea className="input" rows={2} maxLength={200} value={d.instructions} onChange={(e) => set("instructions", e.target.value)} />
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-bold">Picture and QR</h2>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["item", hasItemPhoto ? "Item photo" : "Item photo (none yet)"],
                ["custom", "Upload a photo"],
                ["none", "No picture"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => (k === "custom" && !d.photoId ? fileRef.current?.click() : set("photo", k))}
                className={`rounded-lg border-2 px-3 py-2 text-sm font-semibold ${d.photo === k ? "border-raw bg-blue-50" : "border-slate-200"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onPhoto(f);
              e.target.value = "";
            }}
          />
          {d.photo === "custom" && (
            <button type="button" className="text-sm text-raw underline" onClick={() => fileRef.current?.click()}>
              {uploading ? "Uploading…" : "📷 Take or choose a different photo"}
            </button>
          )}
          <div>
            <label className="label">QR code size</label>
            <div className="flex gap-2">
              {(["S", "M", "L"] as const).map((q) => (
                <button key={q} type="button" onClick={() => set("qrSize", q)} className={`flex-1 rounded-lg border-2 px-3 py-2 font-semibold ${d.qrSize === q ? "border-raw bg-blue-50" : "border-slate-200"}`}>
                  {{ S: "Small", M: "Medium", L: "Large" }[q]}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={d.showBinLetter} onChange={(e) => set("showBinLetter", e.target.checked)} />
            Show the bin letter (BIN A of 2)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={d.perBin} onChange={(e) => set("perBin", e.target.checked)} />
            Print a card for each bin ({faces.length})
          </label>
          <p className="text-xs text-slate-500">Every QR is permanent: scanning it opens this bin in Shop OS with a big Bin empty button that starts the reorder. Changing the design never needs new QR codes.</p>
        </section>

        <section className="card space-y-3">
          {canSetDefault && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
              Make this the default style for new cards
            </label>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={applyToAll} onChange={(e) => setApplyToAll(e.target.checked)} />
            Apply this style to every card in this facility (keeps each card&apos;s own title and photo)
          </label>
          {msg && <p className={msg.ok ? "rounded-lg bg-green-100 p-2 text-green-900" : "rounded-lg bg-red-100 p-2 text-hold"}>{msg.text}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={pending || uploading} onClick={() => save(true)}>
              Save and print
            </button>
            <button type="button" className="btn-secondary" disabled={pending || uploading} onClick={() => save(false)}>
              {pending ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setD({ ...companyDefault });
                setLocalPhoto(null);
                setMsg(null);
              }}
            >
              Reset to default
            </button>
          </div>
        </section>
      </div>

      <div className="lg:sticky lg:top-4 lg:self-start">
        {faces.length > 1 && (
          <div className="mb-2 flex gap-2">
            {faces.map((f, i) => (
              <button key={f.shortId} type="button" onClick={() => setBin(i)} className={`rounded-full px-3 py-1 text-sm font-semibold ${i === bin ? "bg-slate-900 text-white" : "bg-slate-200"}`}>
                Bin {f.binLabel}
              </button>
            ))}
          </div>
        )}
        {face ? <Preview design={d} data={face} photoSrc={d.photo === "custom" ? localPhoto : null} /> : <p>This card has no bins.</p>}
        <p className="mt-2 text-sm text-slate-500">
          Prints {printed} card{printed === 1 ? "" : "s"} at {cardInches(d).w} × {cardInches(d).h} in. In the print window choose <b>Save as PDF</b> to export, or print on cardstock at <b>100% / actual size</b>, then laminate.
        </p>
      </div>
    </div>
  );
}

/** Real-size card scaled to fit the preview column. */
function Preview({ design, data, photoSrc }: { design: CardDesign; data: CardFaceData; photoSrc: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w, h } = cardInches(design);
  const scale = Math.min(1.4, width / (w * 96), 640 / (h * 96));
  return (
    <div ref={ref} className="w-full">
      <div style={{ width: w * 96 * scale, height: h * 96 * scale }} className="overflow-hidden rounded-md shadow-lg ring-1 ring-slate-300">
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: `${w}in`, height: `${h}in` }}>
          <KanbanCardFace design={design} data={data} photoSrc={photoSrc} />
        </div>
      </div>
    </div>
  );
}
