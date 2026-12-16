"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFlash } from "@/components/Flash";
import { NoteField } from "@/components/VoiceButton";

type Step = { id: string; text: string; keyPoint: string | null; safety: string | null; photoId: string | null; settings: [string, string][] | null };

/** Screen 16: SOP viewer, one step per screen with a big Next button (SOP-7). */
export function SopViewer({ sopId, versionId, steps, needsAck }: { sopId: string; versionId: string; steps: Step[]; needsAck: boolean }) {
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<"step" | "list">("step");
  const [feedback, setFeedback] = useState<string | null>(null);
  const { run } = useFlash();
  const router = useRouter();
  const s = steps[i];
  const last = i === steps.length - 1;

  const StepBody = ({ st, n }: { st: Step; n: number }) => (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-2 text-lg font-bold text-slate-500">
        Step {n} of {steps.length}
      </div>
      {st.safety && <div className="mb-3 rounded-xl bg-hold p-3 text-xl font-bold text-white">⚠️ {st.safety}</div>}
      <p className="text-2xl font-semibold leading-snug sm:text-3xl">{st.text}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {st.photoId && <img src={`/api/attachments/${st.photoId}`} alt="" className="mt-4 max-h-[50vh] w-full rounded-xl object-contain" />}
      {st.settings && st.settings.length > 0 && (
        <table className="mt-4 w-full text-xl">
          <tbody>
            {st.settings.map(([k, v], j) => (
              <tr key={j} className="border-b">
                <td className="py-2 pr-4 font-semibold">{k}</td>
                <td className="py-2 font-mono">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {st.keyPoint && <div className="mt-4 rounded-xl bg-wip/30 p-3 text-xl">🔑 {st.keyPoint}</div>}
    </div>
  );

  if (!steps.length) return <p className="text-lg">This SOP has no steps yet.</p>;

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <button className="btn-secondary" onClick={() => setMode(mode === "step" ? "list" : "step")}>
          {mode === "step" ? "Show all steps" : "Step-by-step"}
        </button>
      </div>
      {mode === "list" ? (
        steps.map((st, n) => <StepBody key={st.id} st={st} n={n + 1} />)
      ) : (
        <>
          <StepBody st={s} n={i + 1} />
          <div className="grid grid-cols-3 gap-2">
            <button className="floor-btn border-2 border-slate-300 bg-white disabled:opacity-30" disabled={i === 0} onClick={() => setI(i - 1)}>
              ← Back
            </button>
            <button className="floor-btn col-span-2 bg-raw text-white disabled:opacity-30" disabled={last} onClick={() => setI(i + 1)}>
              Next →
            </button>
          </div>
        </>
      )}
      {needsAck && (mode === "list" || last) && (
        <button
          className="floor-btn bg-ready text-white"
          onClick={async () => {
            const r = await run("sop.ack", { versionId });
            if (r.ok) router.refresh();
          }}
        >
          I&apos;ve read and understand this
        </button>
      )}
      {feedback === null ? (
        <button className="w-full py-4 text-lg text-slate-600 underline" onClick={() => setFeedback("")}>
          This SOP is wrong or missing a step
        </button>
      ) : (
        <div className="card space-y-2">
          <NoteField value={feedback} onChange={setFeedback} placeholder={`What's wrong? (you're on step ${i + 1})`} />
          <button
            className="btn"
            disabled={!feedback.trim()}
            onClick={async () => {
              const r = await run("sop.feedback", { sopId, note: `Step ${i + 1}: ${feedback}` });
              if (r.ok) setFeedback(null);
            }}
          >
            Send to SOP owner
          </button>
        </div>
      )}
    </div>
  );
}
