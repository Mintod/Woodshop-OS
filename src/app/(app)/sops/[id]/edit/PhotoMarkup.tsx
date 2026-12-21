"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Pt = { x: number; y: number };
type Tool = "arrow" | "circle" | "text";
type Mark = { tool: Tool; color: string; a: Pt; b: Pt; text?: string };
const COLORS = [
  ["Red", "#dc2626"],
  ["Yellow", "#facc15"],
  ["Blue", "#1d4ed8"],
  ["White", "#ffffff"],
];

function draw(ctx: CanvasRenderingContext2D, m: Mark) {
  const { width: w, height: h } = ctx.canvas;
  const size = Math.max(w, h);
  const line = size / 130;
  const edge = m.color === "#1d4ed8" || m.color === "#dc2626" ? "#ffffff" : "#111827";
  ctx.lineCap = ctx.lineJoin = "round";
  if (m.tool === "text") {
    ctx.font = `800 ${size / 26}px Arial, sans-serif`;
    ctx.textBaseline = "middle";
    // Keep the words inside the picture
    const x = Math.max(line, Math.min(m.a.x, w - ctx.measureText(m.text ?? "").width - line * 2));
    ctx.lineWidth = line * 1.1;
    ctx.strokeStyle = edge;
    ctx.strokeText(m.text ?? "", x, m.a.y);
    ctx.fillStyle = m.color;
    ctx.fillText(m.text ?? "", x, m.a.y);
    return;
  }
  const path = new Path2D();
  if (m.tool === "circle") {
    path.ellipse((m.a.x + m.b.x) / 2, (m.a.y + m.b.y) / 2, Math.abs(m.b.x - m.a.x) / 2, Math.abs(m.b.y - m.a.y) / 2, 0, 0, Math.PI * 2);
  } else {
    const ang = Math.atan2(m.b.y - m.a.y, m.b.x - m.a.x);
    path.moveTo(m.a.x, m.a.y);
    path.lineTo(m.b.x, m.b.y);
    for (const side of [-0.5, 0.5]) {
      path.moveTo(m.b.x, m.b.y);
      path.lineTo(m.b.x - Math.cos(ang + side) * line * 5, m.b.y - Math.sin(ang + side) * line * 5);
    }
  }
  // A contrasting edge keeps marks visible on light wood and dark machines alike
  ctx.lineWidth = line * 1.7;
  ctx.strokeStyle = edge;
  ctx.stroke(path);
  ctx.lineWidth = line;
  ctx.strokeStyle = m.color;
  ctx.stroke(path);
}

/** Draw arrows, circles and words on a step photo. Saves a new picture, so published versions keep theirs. */
export function PhotoMarkup({ src, onDone, onClose }: { src: string; onDone: (dataUrl: string) => Promise<void>; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const img = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<Tool>("arrow");
  const [color, setColor] = useState(COLORS[0][1]);
  const [text, setText] = useState("");
  const [marks, setMarks] = useState<Mark[]>([]);
  const [live, setLive] = useState<Mark | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const el = new Image();
    el.onload = () => {
      img.current = el;
      setReady(true);
    };
    el.onerror = () => setErr("The photo didn't load. Close this and try again.");
    el.src = src;
  }, [src]);

  const paint = useCallback((all: Mark[]) => {
    const c = canvas.current;
    if (!c || !img.current) return;
    if (c.width !== img.current.naturalWidth) {
      c.width = img.current.naturalWidth;
      c.height = img.current.naturalHeight;
    }
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img.current, 0, 0);
    all.forEach((m) => draw(ctx, m));
  }, []);
  useEffect(() => paint(live ? [...marks, live] : marks), [ready, marks, live, paint]);

  const at = (e: React.PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.current!.width, y: ((e.clientY - r.top) / r.height) * canvas.current!.height };
  };
  const finish = () => {
    if (live && Math.hypot(live.b.x - live.a.x, live.b.y - live.a.y) > canvas.current!.width / 60) setMarks((m) => [...m, live]);
    setLive(null);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Mark up photo" className="fixed inset-0 z-[80] flex flex-col bg-slate-900">
      <div className="flex flex-wrap items-center gap-2 bg-white p-2">
        {(["arrow", "circle", "text"] as Tool[]).map((t) => (
          <button key={t} aria-pressed={tool === t} className={tool === t ? "btn" : "btn-secondary"} onClick={() => setTool(t)}>
            {{ arrow: "↗ Arrow", circle: "◯ Circle", text: "T Text" }[t]}
          </button>
        ))}
        {COLORS.map(([name, c]) => (
          <button key={c} aria-label={name} aria-pressed={color === c} className={`h-11 w-11 rounded-full border-2 ${color === c ? "border-slate-900 ring-2 ring-slate-900 ring-offset-2" : "border-slate-300"}`} style={{ background: c }} onClick={() => setColor(c)} />
        ))}
        <button className="btn-secondary" disabled={!marks.length} onClick={() => setMarks((m) => m.slice(0, -1))}>
          Undo
        </button>
        <div className="ml-auto flex gap-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            className="btn bg-ready"
            disabled={saving || !marks.length}
            onClick={async () => {
              setSaving(true);
              setErr(null);
              try {
                paint(marks);
                await onDone(canvas.current!.toDataURL("image/jpeg", 0.85));
              } catch (e) {
                setErr(e instanceof Error ? e.message : "Couldn't save the photo. Try again.");
                setSaving(false);
              }
            }}
          >
            {saving ? "Saving…" : "Done"}
          </button>
        </div>
        {tool === "text" && <input autoFocus className="input text-lg" aria-label="Words to place" placeholder="Type the words, then tap the photo where they go" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} />}
        {err && (
          <p role="alert" className="w-full font-semibold text-hold">
            {err}
          </p>
        )}
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2">
        <canvas
          ref={canvas}
          className="max-h-full max-w-full cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if (!ready || saving) return;
            const p = at(e);
            if (tool === "text") {
              if (text.trim()) setMarks((m) => [...m, { tool, color, a: p, b: p, text: text.trim() }]);
              return;
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            setLive({ tool, color, a: p, b: p });
          }}
          onPointerMove={(e) => live && setLive({ ...live, b: at(e) })}
          onPointerUp={finish}
          onPointerCancel={() => setLive(null)}
        />
      </div>
    </div>
  );
}
