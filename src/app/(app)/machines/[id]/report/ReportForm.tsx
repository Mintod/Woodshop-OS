"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFlash } from "@/components/Flash";
import { PhotoInput } from "@/components/PhotoInput";
import { NoteField } from "@/components/VoiceButton";

/** Screen 13 / MNT-1: what's wrong, can it still run, optional photo. Nothing else. */
export function ReportForm({ machineId, commonIssues }: { machineId: string; commonIssues: string[] }) {
  const { run } = useFlash();
  const router = useRouter();
  const [issue, setIssue] = useState("");
  const [canRun, setCanRun] = useState<"YES" | "CARE" | "NO" | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 text-2xl font-bold">1. What&apos;s wrong?</h2>
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          {commonIssues.map((c) => (
            <button key={c} className={`min-h-[64px] rounded-xl px-4 text-left text-lg font-semibold ${issue === c ? "bg-raw text-white" : "border-2 border-slate-300 bg-white"}`} onClick={() => setIssue(c)}>
              {c}
            </button>
          ))}
        </div>
        <NoteField value={commonIssues.includes(issue) ? "" : issue} onChange={setIssue} placeholder="Or say / type what's wrong" rows={2} />
      </section>
      <section>
        <h2 className="mb-2 text-2xl font-bold">2. Can it still run?</h2>
        <div className="grid grid-cols-3 gap-2">
          {([
            ["YES", "Yes", "bg-ready text-white"],
            ["CARE", "Yes, with care", "bg-wip text-slate-900"],
            ["NO", "No, it's down", "bg-hold text-white"],
          ] as const).map(([k, l, c]) => (
            <button key={k} className={`min-h-[80px] rounded-xl text-lg font-bold ${canRun === k ? c + " ring-4 ring-slate-900" : "border-2 border-slate-300 bg-white"}`} onClick={() => setCanRun(k)}>
              {l}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-2xl font-bold">3. Photo (optional)</h2>
        <PhotoInput value={photo} onChange={setPhoto} />
      </section>
      <button
        className="floor-btn bg-raw text-white disabled:opacity-40"
        disabled={!issue.trim() || !canRun || busy}
        onClick={async () => {
          setBusy(true);
          const r = await run("machine.report", { machineId, issue: issue.trim(), canRun, photo });
          setBusy(false);
          if (r.ok) router.push(`/machines/${machineId}`);
        }}
      >
        Send to maintenance
      </button>
    </div>
  );
}
