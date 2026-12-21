"use client";
import { useEffect, useRef, useState } from "react";
import { formatMeasure, type TrendFormat } from "@/lib/outputFormat";

export type TrendPoint = { date: string; value: number | null; target: number | null };

const SERIES = "#257de0";
const INK2 = "#666666";

const day = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...o });

/** Round axis steps: 1, 2, 2.5 or 5 times a power of ten, about four of them. */
function ticks(max: number) {
  const raw = (max || 1) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  const out = [0];
  while (out[out.length - 1] < max) out.push(Number((out[out.length - 1] + step).toPrecision(10)));
  return out;
}

/** One measure by day, with its target as a dashed line. Bars for a count, a line for a rate. */
export function TrendChart({ title, sub, points, format, kind }: { title: string; sub: string; points: TrendPoint[]; format: TrendFormat; kind: "bar" | "line" }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const h = 210;
  const m = { t: 22, r: 12, b: 24, l: 48 };
  const n = points.length;
  const ys = ticks(Math.max(0, ...points.flatMap((p) => [p.value ?? 0, p.target ?? 0])));
  const top = ys[ys.length - 1];
  const slot = (w - m.l - m.r) / Math.max(1, n);
  const x = (i: number) => m.l + slot * (i + 0.5);
  const y = (v: number) => m.t + (h - m.t - m.b) * (1 - v / top);
  const barW = Math.max(2, Math.min(24, slot - 2));

  // The target can change part-way through, so it is drawn as a step per day.
  let targetPath = "";
  points.forEach((p, i) => {
    if (p.target === null) return;
    const joined = i > 0 && points[i - 1].target !== null;
    targetPath += `${joined ? "L" : "M"}${m.l + slot * i},${y(p.target)}H${m.l + slot * (i + 1)}`;
  });
  let line = "";
  points.forEach((p, i) => {
    if (p.value !== null) line += `${i > 0 && points[i - 1].value !== null ? "L" : "M"}${x(i)},${y(p.value)}`;
  });
  const lastTarget = [...points].reverse().find((p) => p.target !== null)?.target ?? null;
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - m.l - m.r) / 64))));
  const at = hover !== null ? points[hover] : null;
  const pick = (clientX: number, el: Element) => {
    const i = Math.floor((clientX - el.getBoundingClientRect().left) / slot);
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  return (
    <figure className="card">
      <figcaption>
        <div className="text-lg font-bold">{title}</div>
        <div className="text-sm text-slate-600">{sub}</div>
      </figcaption>
      <div ref={box} className="relative mt-2">
        <svg
          width={w}
          height={h}
          className="block max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
          role="img"
          aria-label={`${title}, ${n} days. The table below has every value.`}
          tabIndex={0}
          onFocus={() => setHover((i) => i ?? n - 1)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            setHover((i) => Math.min(n - 1, Math.max(0, (i ?? n - 1) + (e.key === "ArrowLeft" ? -1 : 1))));
          }}
        >
          {ys.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#c2c2c2" : "#e8e8e8"} />
              <text x={m.l - 6} y={y(t) + 4} textAnchor="end" fontSize={12} fill={INK2}>
                {format === "dollars" ? `$${t.toLocaleString("en-US")}` : t.toLocaleString("en-US")}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            (n - 1 - i) % every === 0 ? (
              <text key={p.date} x={x(i)} y={h - 6} textAnchor="middle" fontSize={12} fill={INK2}>
                {day(p.date, { month: "numeric", day: "numeric" })}
              </text>
            ) : null,
          )}
          {kind === "line" && hover !== null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={h - m.b} stroke="#c2c2c2" />}
          {kind === "bar" &&
            points.map((p, i) => {
              if (!p.value) return null;
              const r = Math.min(4, barW / 2, y(0) - y(p.value));
              const l = x(i) - barW / 2;
              return (
                <path
                  key={p.date}
                  d={`M${l},${y(0)}V${y(p.value) + r}q0,${-r} ${r},${-r}h${barW - 2 * r}q${r},0 ${r},${r}V${y(0)}Z`}
                  fill={SERIES}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              );
            })}
          {targetPath && <path d={targetPath} fill="none" stroke={INK2} strokeWidth={1.5} strokeDasharray="6 4" />}
          {kind === "line" && <path d={line} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {kind === "line" &&
            points.map((p, i) =>
              // A dot on the last day, the hovered day, and any day with no neighbor to draw a line to.
              p.value !== null && (i === n - 1 || i === hover || ((points[i - 1]?.value ?? null) === null && (points[i + 1]?.value ?? null) === null)) ? (
                <circle key={p.date} cx={x(i)} cy={y(p.value)} r={5} fill={SERIES} stroke="#fff" strokeWidth={2} />
              ) : null,
            )}
          {lastTarget !== null && (
            <text x={w - m.r} y={12} textAnchor="end" fontSize={12} fill={INK2}>
              - - Target {formatMeasure(lastTarget, format)}
            </text>
          )}
          <rect
            x={m.l}
            y={0}
            width={w - m.l - m.r}
            height={h}
            fill="transparent"
            onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {at && hover !== null && (
          <div
            className="pointer-events-none absolute top-4 z-10 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-lg"
            style={x(hover) > w / 2 ? { right: w - x(hover) + 12 } : { left: x(hover) + 12 }}
          >
            <div className="text-slate-600">{day(at.date, { weekday: "short", month: "short", day: "numeric" })}</div>
            <div className="text-lg font-bold">{at.value === null ? "Not entered" : formatMeasure(at.value, format)}</div>
            {at.target !== null && <div className="text-slate-600">Target {formatMeasure(at.target, format)}</div>}
          </div>
        )}
      </div>
    </figure>
  );
}
