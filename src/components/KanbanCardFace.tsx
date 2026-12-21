import { CARD_FIELDS, cardInches, inkOn, type CardDesign, type CardFaceData } from "@/lib/cardDesign";

/**
 * One printed kanban card, drawn at real size in inches. Used by the designer preview
 * (scaled down on screen) and by the print sheet, so what you see is what prints.
 * No hooks: renders on the server and in the browser.
 */
export function KanbanCardFace({ design: d, data, photoSrc }: { design: CardDesign; data: CardFaceData; photoSrc?: string | null }) {
  const { w, h } = cardInches(d);
  const portrait = d.orientation === "portrait";
  const s = Math.min(w, h) / 3; // type scale: 1.0 on a 3 × 5 card
  const pt = (n: number) => `${(n * s).toFixed(2)}pt`;
  const ink = inkOn(d.color);
  const photoId = d.photo === "item" ? data.itemPhotoId : d.photo === "custom" ? d.photoId : null;
  const src = d.photo === "none" ? null : photoSrc ?? (photoId ? `/api/attachments/${photoId}` : null);
  const qrFrac = { S: 0.34, M: 0.44, L: 0.56 }[d.qrSize];
  const qrIn = Math.min(w, h) * qrFrac;
  const title = d.title.trim() || data.itemName;
  const fields = d.fields.filter((f) => data.values[f]);

  const band = (
    <div style={{ background: d.color, color: ink, display: "flex", alignItems: "center", gap: "0.08in", padding: `${0.04 * s}in ${0.1 * s}in`, flex: "none" }}>
      <div style={{ fontWeight: 800, fontSize: pt(9), letterSpacing: "0.04em", flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.bandText}</div>
      {d.showBinLetter && data.binLabel && (
        <div style={{ fontWeight: 900, fontSize: pt(13), whiteSpace: "nowrap" }}>
          BIN {data.binLabel}
          {data.binCount > 1 && <span style={{ fontWeight: 600, fontSize: pt(8) }}> of {data.binCount}</span>}
        </div>
      )}
    </div>
  );

  const photo = src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      style={
        portrait
          ? { width: "100%", height: `${h * 0.3}in`, objectFit: "contain", background: "#f8fafc", borderRadius: "0.05in", flex: "none" }
          : { width: `${qrIn}in`, height: `${qrIn}in`, objectFit: "contain", background: "#f8fafc", borderRadius: "0.05in", flex: "none" }
      }
    />
  ) : null;

  const qr = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: "none", width: `${qrIn}in` }}>
      <div style={{ width: `${qrIn}in`, height: `${qrIn}in` }} dangerouslySetInnerHTML={{ __html: data.qrSvg.replace("<svg", '<svg width="100%" height="100%"') }} />
      <div style={{ fontFamily: '"Courier New", monospace', fontWeight: 700, fontSize: pt(8.5), marginTop: "0.03in", whiteSpace: "nowrap" }}>{data.shortId}</div>
      <div style={{ fontSize: pt(6.5), fontWeight: 700, color: "#475569", letterSpacing: "0.05em" }}>SCAN TO REORDER</div>
    </div>
  );

  const info = (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: `${0.04 * s}in` }}>
      <div style={{ fontWeight: 800, fontSize: pt(title.length > 34 ? 12 : 15), lineHeight: 1.08 }}>{title}</div>
      {d.subtitle.trim() && <div style={{ fontSize: pt(9), color: "#334155", lineHeight: 1.15 }}>{d.subtitle}</div>}
      {fields.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: `${0.03 * s}in ${0.1 * s}in`, marginTop: `${0.03 * s}in` }}>
          {fields.map((f) => (
            <div key={f} style={{ minWidth: 0, borderBottom: "1px solid #cbd5e1", gridColumn: f === "notes" || (f === "location" && (data.values.location ?? "").length > 16) ? "1 / -1" : undefined }}>
              <div style={{ fontSize: pt(5.8), fontWeight: 700, color: "#64748b", letterSpacing: "0.05em", textTransform: "uppercase" }}>{CARD_FIELDS[f]}</div>
              <div style={{ fontSize: pt(9.5), fontWeight: 700, lineHeight: 1.15, overflow: "hidden", overflowWrap: "anywhere", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: f === "notes" ? 3 : 2 }}>{data.values[f]}</div>
            </div>
          ))}
        </div>
      )}
      {d.extra.trim() && <div style={{ fontSize: pt(8.5), fontWeight: 700, marginTop: `${0.03 * s}in` }}>{d.extra}</div>}
    </div>
  );

  const instructions = d.instructions.trim() ? (
    <div style={{ background: `${d.color}1f`, borderLeft: `${0.05 * s}in solid ${d.color}`, padding: `${0.04 * s}in ${0.08 * s}in`, fontSize: pt(7.5), lineHeight: 1.2, flex: "none" }}>{d.instructions}</div>
  ) : null;

  return (
    <div
      className="kanban-card-face"
      style={{
        width: `${w}in`,
        height: `${h}in`,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        background: "#fff",
        color: "#111",
        fontFamily: "Arial, Helvetica, sans-serif",
        boxSizing: "border-box",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {band}
      {portrait ? (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: `${0.08 * s}in`, padding: `${0.1 * s}in` }}>
          {photo}
          {info}
          <div style={{ display: "flex", gap: `${0.1 * s}in`, alignItems: "flex-end" }}>
            {qr}
            <div style={{ flex: 1 }}>{instructions}</div>
          </div>
        </div>
      ) : (
        <>
          <div style={{ flex: 1, minHeight: 0, display: "flex", gap: `${0.1 * s}in`, padding: `${0.08 * s}in ${0.1 * s}in`, alignItems: "flex-start" }}>
            {photo}
            {info}
            {qr}
          </div>
          {instructions && <div style={{ padding: `0 ${0.1 * s}in ${0.08 * s}in` }}>{instructions}</div>}
        </>
      )}
    </div>
  );
}
