"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFlash } from "@/components/Flash";
import { NoteField } from "@/components/VoiceButton";
import { videoEmbedUrl } from "@/lib/sopVideo";

type Step = { id: string; text: string; keyPoint: string | null; safety: string | null; photoId: string | null; settings: [string, string][] | null; videoUrl: string | null };

/** Screen 16: SOP viewer, one step per screen with a big Next button (SOP-7). */
export function SopViewer({ sopId, versionId, steps, needsAck }: { sopId: string; versionId: string; steps: Step[]; needsAck: boolean }) {
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<"step" | "list">("step");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const { run } = useFlash();
  const router = useRouter();
  const s = steps[i];
  const last = i === steps.length - 1;

  const stepBody = (st: Step, n: number) => (
    <div key={st.id} className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-2 text-lg font-bold text-slate-500">
        Step {n} of {steps.length}
      </div>
      {st.safety && <div className="mb-3 rounded-xl bg-hold p-3 text-xl font-bold text-white">⚠️ {st.safety}</div>}
      {st.text && <p className="whitespace-pre-line text-2xl font-semibold leading-snug sm:text-3xl">{st.text}</p>}
      {st.photoId && (
        <button className="mt-4 block w-full" aria-label="Make the picture bigger" onClick={() => setZoom(st.photoId)}>
          {/* A page from an uploaded document has no text of its own, so it gets the full width */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/attachments/${st.photoId}`} alt={st.text || `Step ${n}`} className={`w-full rounded-xl object-contain ${st.text ? "max-h-[50vh]" : ""}`} />
        </button>
      )}
      {st.videoUrl && <StepVideo url={st.videoUrl} />}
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
        steps.map((st, n) => stepBody(st, n + 1))
      ) : (
        <>
          {stepBody(s, i + 1)}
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
      {zoom && (
        <div role="dialog" aria-modal="true" aria-label="Picture" className="fixed inset-0 z-[80] overflow-auto bg-slate-900">
          <button className="btn-secondary fixed right-3 top-3 z-10 min-h-[56px] px-6 text-lg shadow-lg" onClick={() => setZoom(null)}>
            Close
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/attachments/${zoom}`} alt="" className="w-[max(100%,1100px)] max-w-none" />
        </div>
      )}
    </div>
  );
}

function StepVideo({ url }: { url: string }) {
  const embed = videoEmbedUrl(url);
  if (!embed)
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="floor-btn mt-4 border-2 border-slate-300 bg-white">
        ▶️ Watch the video
      </a>
    );
  return <iframe src={embed} title="Step video" className="mt-4 aspect-video w-full rounded-xl" allow="fullscreen; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />;
}
