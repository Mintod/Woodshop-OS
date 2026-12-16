"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { WASTES } from "@/lib/constants";
import { useFlash } from "@/components/Flash";
import { NoteField } from "@/components/VoiceButton";
import { PhotoInput } from "@/components/PhotoInput";

/** Screen 22 / KZN-1: under-a-minute suggestion. */
export function KaizenForm({ areas }: { areas: string[] }) {
  const { run } = useFlash();
  const router = useRouter();
  const [problem, setProblem] = useState("");
  const [waste, setWaste] = useState<string | null>(null);
  const [idea, setIdea] = useState("");
  const [area, setArea] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-xl font-bold">What&apos;s frustrating or slow?</h2>
        <NoteField value={problem} onChange={setProblem} placeholder="e.g. I walk to the back shelf for screws 10 times a day" />
      </section>
      <section>
        <h2 className="mb-2 text-xl font-bold">What kind of waste is it?</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WASTES.map((w) => (
            <button key={w.key} className={`min-h-[72px] rounded-xl p-2 font-semibold ${waste === w.key ? "bg-raw text-white" : "border-2 border-slate-300 bg-white"}`} onClick={() => setWaste(waste === w.key ? null : w.key)}>
              <div className="text-2xl">{w.icon}</div>
              {w.label}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xl font-bold">Your idea to fix it (optional)</h2>
        <NoteField value={idea} onChange={setIdea} placeholder="e.g. Keep a two-bin of screws at each bench" />
      </section>
      <section className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Area</label>
          <select className="input min-h-[56px]" value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">Pick area…</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <PhotoInput value={photo} onChange={setPhoto} />
      </section>
      <button
        className="floor-btn bg-ready text-white disabled:opacity-40"
        disabled={!problem.trim()}
        onClick={async () => {
          const r = await run("kaizen.submit", { problem, wasteType: waste, idea: idea || null, area: area || null, photo });
          if (r.ok) router.push("/kaizen");
        }}
      >
        Send my idea
      </button>
    </div>
  );
}
