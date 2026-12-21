"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFlash } from "@/components/Flash";
import { NoteField } from "@/components/VoiceButton";
import { PhotoInput } from "@/components/PhotoInput";

const MINUTES = [0, 5, 15, 30, 60, 120];
const pick = (on: boolean) => `min-h-[64px] rounded-xl p-2 text-lg font-semibold ${on ? "bg-raw text-white" : "border-2 border-slate-300 bg-white"}`;

/** Log a defect or lost time: what, how long, where, photo. Only the first two are needed. */
export function QualityForm({ types, areas }: { types: { id: string; name: string; kind: string }[]; areas: { id: string; name: string }[] }) {
  const { run } = useFlash();
  const router = useRouter();
  const [kind, setKind] = useState("DEFECT");
  const [typeId, setTypeId] = useState("");
  const [minutes, setMinutes] = useState("");
  const [pieces, setPieces] = useState("1");
  const [material, setMaterial] = useState("");
  const [foundInId, setFoundIn] = useState("");
  const [originId, setOrigin] = useState("");
  const [jobRef, setJobRef] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const defect = kind === "DEFECT";
  const ready = !!typeId && minutes !== "" && Number(minutes) >= 0 && (defect ? Number(pieces) >= 1 : Number(minutes) > 0);

  const area = (label: string, value: string, set: (v: string) => void) => (
    <label className="block">
      <span className="label">{label}</span>
      <select className="input min-h-[56px]" value={value} onChange={(e) => set(e.target.value)}>
        <option value="">Not sure</option>
        {areas.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["DEFECT", "❌ Defect"],
            ["DOWNTIME", "⏳ Lost time"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            className={pick(kind === k)}
            onClick={() => {
              setKind(k);
              setTypeId("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <section>
        <h2 className="mb-2 text-xl font-bold">{defect ? "What's wrong?" : "What stopped the work?"}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {types
            .filter((t) => t.kind === kind)
            .map((t) => (
              <button key={t.id} type="button" aria-pressed={typeId === t.id} className={pick(typeId === t.id)} onClick={() => setTypeId(t.id)}>
                {t.name}
              </button>
            ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xl font-bold">{defect ? "Minutes to fix or remake it" : "Minutes lost"}</h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {MINUTES.filter((m) => defect || m > 0).map((m) => (
            <button key={m} type="button" aria-pressed={minutes === String(m)} className={pick(minutes === String(m))} onClick={() => setMinutes(String(m))}>
              {m}
            </button>
          ))}
        </div>
        <label className="mt-2 block max-w-xs">
          <span className="label">Or type the minutes</span>
          <input className="input min-h-[56px]" type="number" inputMode="numeric" min={0} max={10000} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
      </section>
      <section className="grid gap-3 sm:grid-cols-2">
        {area(defect ? "Where was it found?" : "Which area?", foundInId, setFoundIn)}
        {defect && area("Where did it start?", originId, setOrigin)}
        {defect && (
          <label className="block">
            <span className="label">Pieces affected</span>
            <input className="input min-h-[56px]" type="number" inputMode="numeric" min={1} max={10000} value={pieces} onChange={(e) => setPieces(e.target.value)} />
          </label>
        )}
        {defect && (
          <label className="block">
            <span className="label">Wasted material, $ (optional)</span>
            <input className="input min-h-[56px]" type="number" inputMode="decimal" min={0} value={material} onChange={(e) => setMaterial(e.target.value)} />
          </label>
        )}
        <label className="block">
          <span className="label">Job or piece (optional)</span>
          <input className="input min-h-[56px]" maxLength={40} value={jobRef} onChange={(e) => setJobRef(e.target.value)} />
        </label>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-bold">Note and photo (optional)</h2>
        <NoteField value={note} onChange={setNote} placeholder="What happened?" />
        <PhotoInput value={photo} onChange={setPhoto} />
      </section>
      <button
        type="button"
        className="floor-btn bg-ready text-white disabled:opacity-40"
        disabled={!ready || busy}
        onClick={async () => {
          setBusy(true);
          const r = await run("quality.log", {
            typeId,
            minutesLost: Math.round(Number(minutes)),
            pieces: defect ? Math.round(Number(pieces)) : 1,
            materialCost: defect && material ? Number(material) : null,
            foundInId: foundInId || null,
            originId: defect ? originId || null : null,
            jobRef: jobRef.trim() || null,
            note: note.trim() || null,
            photo,
          });
          setBusy(false);
          if (r.ok) router.push("/quality");
        }}
      >
        Save
      </button>
    </div>
  );
}
