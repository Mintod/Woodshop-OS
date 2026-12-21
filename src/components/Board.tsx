"use client";
import { useEffect, useRef, useState } from "react";
import type { BoardData } from "@/lib/board";
import { TimerTile } from "./TimerTile";

const STATUS_LABEL: Record<string, string> = { DOWN: "DOWN", RUNNING_WITH_ISSUE: "Issue", UNDER_PM: "PM" };

/**
 * Live board for the shop dashboard (screen 5) and kiosk displays (screen 6, VIS-1..4).
 * Polls every 4 s so an andon shows within 5 s (acceptance criterion 15.1).
 * Color language matches the shop color code; no individual speed rankings (VIS-4).
 */
export function Board({ token, tv, initial }: { token?: string; tv?: boolean; initial?: BoardData }) {
  const [data, setData] = useState<BoardData | null>(initial ?? null);
  const [err, setErr] = useState<string | null>(null);
  const seen = useRef<Set<string>>(new Set(initial?.andons.map((a) => a.id) ?? []));
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/board${token ? `?token=${encodeURIComponent(token)}` : ""}`, { headers: { "x-sos-poll": "1" }, cache: "no-store" });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message ?? `HTTP ${r.status}`);
        const j = (await r.json()) as BoardData;
        if (stop) return;
        const fresh = j.andons.filter((a) => !seen.current.has(a.id));
        if (fresh.length && tv) beep(audio);
        j.andons.forEach((a) => seen.current.add(a.id));
        setData(j);
        setErr(null);
      } catch (e) {
        setErr(String((e as Error).message));
      }
    };
    tick();
    const iv = window.setInterval(tick, 4000);
    return () => {
      stop = true;
      clearInterval(iv);
    };
  }, [token, tv]);

  if (!data) return <p className="p-8 text-2xl">{err ?? "Loading…"}</p>;
  const big = tv ? "text-3xl" : "text-lg";
  const head = tv ? "text-4xl" : "text-xl";

  return (
    <div className={tv ? "min-h-screen bg-slate-950 p-6 text-white" : ""}>
      {tv && (
        <div className="mb-4 flex items-baseline justify-between">
          <h1 className="text-5xl font-black">{data.facility.name}</h1>
          <Clock />
        </div>
      )}
      {err && <p className="mb-2 rounded bg-amber-200 p-2 text-amber-900">Connection problem: {err}. Showing last data.</p>}
      <div className={`grid gap-4 ${tv ? "lg:grid-cols-3" : "lg:grid-cols-3"}`}>
        <section className={panel(tv)}>
          <h2 className={`${head} mb-3 font-black`}>🚨 Andon</h2>
          {data.andons.length === 0 && <p className={`${big} opacity-60`}>All clear</p>}
          <ul className="space-y-2">
            {data.andons.map((a) => (
              <li
                key={a.id}
                className={`rounded-xl p-3 ${big} ${a.status === "RAISED" ? "animate-pulse bg-hold text-white" : "bg-amber-300 text-slate-900"}`}
              >
                <div className="font-black">{a.label}</div>
                <div className={tv ? "text-2xl" : "text-base"}>
                  {a.where ?? ""} · {a.ageMinutes} min
                  {a.acknowledgedBy ? ` · ${a.acknowledgedBy} on the way` : " · waiting"}
                  {a.escalationLevel > 0 ? " · ESCALATED" : ""}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className={panel(tv)}>
          <h2 className={`${head} mb-3 font-black`}>⚙️ Machines</h2>
          {data.machines.length === 0 && <p className={`${big} opacity-60`}>All running</p>}
          <ul className="space-y-2">
            {data.machines.map((m) => (
              <li key={m.id} className={`flex justify-between rounded-xl p-3 ${big} ${m.status === "DOWN" ? "bg-hold text-white" : "bg-amber-300 text-slate-900"}`}>
                <span className="font-bold">{m.name}</span>
                <span className="font-black">{STATUS_LABEL[m.status] ?? m.status}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={panel(tv)}>
          <h2 className={`${head} mb-3 font-black`}>📦 Kanban signals ({data.signals.length})</h2>
          {data.signals.length === 0 && <p className={`${big} opacity-60`}>Nothing to refill</p>}
          <ul className="space-y-2">
            {data.signals.slice(0, tv ? 10 : 50).map((s) => (
              <li key={s.id} className={`rounded-xl p-3 ${tv ? "text-2xl" : "text-base"} ${s.urgent ? "bg-hold text-white" : s.overdue ? "bg-amber-300 text-slate-900" : tv ? "bg-blue-900" : "bg-blue-50"}`}>
                <div className="font-bold">
                  {s.urgent ? "BOTH BINS EMPTY · " : ""}
                  {s.item}
                </div>
                <div className="opacity-90">
                  {s.location}
                  {s.bin ? ` bin ${s.bin}` : ""} · {s.qty} {s.uom} · {s.status.toLowerCase()} · {s.ageHours} h
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {data.timers.length > 0 && (
        <section className={`mt-4 ${panel(tv)}`}>
          <h2 className={`${head} mb-3 font-black`}>⏱️ Jobs being timed</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.timers.map((t) => (
              <TimerTile key={t.id} run={t} serverNow={data.generatedAt} size={tv ? "tv" : "md"} />
            ))}
          </div>
        </section>
      )}
      {!tv && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="Open tasks" value={data.stats.openTasks} />
          <Stat label="Escalated tasks" value={data.stats.overdueTasks} warn={data.stats.overdueTasks > 0} />
          <Stat label="Open maint. tickets" value={data.stats.ticketsOpen} />
          <Stat label="Bins signaled today" value={data.stats.signaledToday} />
          <Stat label="Restocked today" value={data.stats.restockedToday} />
        </div>
      )}
    </div>
  );
}

function panel(tv?: boolean) {
  return tv ? "rounded-2xl bg-slate-900 p-4" : "card";
}

function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className={`card text-center ${warn ? "border-2 border-hold" : ""}`}>
      <div className="text-3xl font-black">{value}</div>
      <div className="text-sm text-slate-600">{label}</div>
    </div>
  );
}

function Clock() {
  const [t, setT] = useState("");
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    f();
    const iv = setInterval(f, 15000);
    return () => clearInterval(iv);
  }, []);
  return <span className="text-4xl font-bold tabular-nums">{t}</span>;
}

function beep(ref: React.MutableRefObject<AudioContext | null>) {
  try {
    ref.current = ref.current ?? new AudioContext();
    const ctx = ref.current;
    [0, 0.35, 0.7].forEach((d) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.25;
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + d);
      o.stop(ctx.currentTime + d + 0.22);
    });
  } catch {}
}
