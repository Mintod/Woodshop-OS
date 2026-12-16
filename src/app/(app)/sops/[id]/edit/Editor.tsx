"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SopType } from "@prisma/client";
import { fileToDataUrl, uploadPhoto } from "@/lib/client/image";
import { VoiceButton } from "@/components/VoiceButton";
import { saveSopDraft } from "../../actions";

type Step = { text: string; keyPoint: string; safety: string; photoId: string | null; settings: [string, string][] };
const TYPES: SopType[] = ["OPERATING", "SETUP", "TOOLING", "SAFETY", "MAINTENANCE", "QUALITY", "PROCESS", "FINISHING"];

/** Screen 17 / SOP-8: photo-first step builder. Take photos, add one line per photo, save. */
export function Editor(props: { sopId: string; title: string; type: SopType; requiresAck: boolean; changeNote: string; steps: Step[] }) {
  const router = useRouter();
  const [title, setTitle] = useState(props.title);
  const [type, setType] = useState<SopType>(props.type);
  const [requiresAck, setRequiresAck] = useState(props.requiresAck);
  const [changeNote, setChangeNote] = useState(props.changeNote);
  const [steps, setSteps] = useState<Step[]>(props.steps.length ? props.steps : [{ text: "", keyPoint: "", safety: "", photoId: null, settings: [] }]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const upd = (i: number, patch: Partial<Step>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) =>
    setSteps((s) => {
      const n = [...s];
      const [x] = n.splice(i, 1);
      n.splice(Math.max(0, Math.min(n.length, i + d)), 0, x);
      return n;
    });

  /** Add several photos at once: each becomes a new step. */
  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    const added: Step[] = [];
    for (const f of Array.from(files)) {
      const id = await uploadPhoto(await fileToDataUrl(f), "Sop", props.sopId);
      added.push({ text: "", keyPoint: "", safety: "", photoId: id, settings: [] });
    }
    setSteps((s) => [...s.filter((x) => x.text || x.photoId), ...added]);
    setUploading(false);
  };

  const save = async () => {
    setSaving(true);
    await saveSopDraft({ sopId: props.sopId, title, type, requiresAck, changeNote, steps: steps.map((s) => ({ ...s, settings: s.settings.filter(([k]) => k.trim()) })) });
    setSaving(false);
    setMsg("Draft saved.");
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Title</label>
          <input className="input text-lg" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className="label">Type</label>
          <select className="input" value={type} onChange={(e) => setType(e.target.value as SopType)}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t.charAt(0) + t.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end">
          <input type="checkbox" checked={requiresAck} onChange={(e) => setRequiresAck(e.target.checked)} /> Qualified operators must acknowledge this version
        </label>
        <div className="sm:col-span-2">
          <label className="label">What changed in this version?</label>
          <input className="input" value={changeNote} onChange={(e) => setChangeNote(e.target.value)} />
        </div>
      </div>

      <label className="floor-btn cursor-pointer bg-raw text-white">
        📷 {uploading ? "Uploading…" : "Add photos (one step per photo)"}
        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => addPhotos(e.target.files)} />
      </label>

      {steps.map((s, i) => (
        <div key={i} className="card space-y-2">
          <div className="flex items-center justify-between">
            <b>Step {i + 1}</b>
            <div className="flex gap-1">
              <button className="btn-secondary" onClick={() => move(i, -1)} disabled={i === 0}>
                ↑
              </button>
              <button className="btn-secondary" onClick={() => move(i, 1)} disabled={i === steps.length - 1}>
                ↓
              </button>
              <button className="btn-secondary text-hold" onClick={() => setSteps((x) => x.filter((_, j) => j !== i))}>
                Delete
              </button>
            </div>
          </div>
          <div className="flex gap-3">
            {s.photoId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/attachments/${s.photoId}`} alt="" className="h-28 w-28 rounded-lg object-cover" />
            ) : (
              <label className="flex h-28 w-28 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed text-sm text-slate-500">
                + photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) upd(i, { photoId: await uploadPhoto(await fileToDataUrl(f), "Sop", props.sopId) });
                  }}
                />
              </label>
            )}
            <div className="flex-1 space-y-2">
              <div className="flex gap-2">
                <input className="input text-lg" placeholder="One short instruction" value={s.text} onChange={(e) => upd(i, { text: e.target.value })} />
                <VoiceButton onText={(t) => upd(i, { text: s.text ? `${s.text} ${t}` : t })} />
              </div>
              <input className="input" placeholder="Key point (why it matters, what good looks like)" value={s.keyPoint} onChange={(e) => upd(i, { keyPoint: e.target.value })} />
              <input className="input border-red-300" placeholder="Safety callout (optional)" value={s.safety} onChange={(e) => upd(i, { safety: e.target.value })} />
            </div>
          </div>
          <details>
            <summary className="cursor-pointer text-sm text-slate-600">Settings table ({s.settings.length})</summary>
            <div className="mt-2 space-y-1">
              {s.settings.map(([k, v], j) => (
                <div key={j} className="flex gap-1">
                  <input className="input" placeholder="Setting (e.g. Fence)" value={k} onChange={(e) => upd(i, { settings: s.settings.map((x, n) => (n === j ? [e.target.value, x[1]] : x)) })} />
                  <input className="input" placeholder="Value (e.g. 3-1/2 in)" value={v} onChange={(e) => upd(i, { settings: s.settings.map((x, n) => (n === j ? [x[0], e.target.value] : x)) })} />
                </div>
              ))}
              <button className="btn-secondary" onClick={() => upd(i, { settings: [...s.settings, ["", ""]] })}>
                + setting row
              </button>
            </div>
          </details>
        </div>
      ))}
      <button className="btn-secondary w-full" onClick={() => setSteps((s) => [...s, { text: "", keyPoint: "", safety: "", photoId: null, settings: [] }])}>
        + Add step
      </button>
      <div className="sticky bottom-0 flex items-center gap-3 bg-slate-50 py-3">
        <button className="btn" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save draft"}
        </button>
        {msg && <span className="text-green-700">{msg}</span>}
      </div>
    </div>
  );
}
