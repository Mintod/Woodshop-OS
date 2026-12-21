"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SopType } from "@prisma/client";
import { SOP_FILE_ACCEPT, filesToPictures, uploadSopPicture, uploadSopPictures } from "@/lib/client/sopFiles";
import { SOP_TYPES, sopTypeLabel } from "@/lib/sopTypes";
import { VoiceButton } from "@/components/VoiceButton";
import { saveSopDraft } from "../../actions";
import { PhotoMarkup } from "./PhotoMarkup";

type Step = { key: number; text: string; keyPoint: string; safety: string; photoId: string | null; videoUrl: string; settings: [string, string][] };
type Form = { title: string; type: SopType; machineIds: string[]; requiresAck: boolean; changeNote: string; steps: Step[] };

let nextKey = 1;
const blank = (photoId: string | null = null): Step => ({ key: nextKey++, text: "", keyPoint: "", safety: "", photoId, videoUrl: "", settings: [] });
const isEmpty = (s: Step) => !s.text.trim() && !s.photoId && !s.keyPoint.trim() && !s.safety.trim() && !s.videoUrl.trim() && !s.settings.length;

/** Screen 17 / SOP-8: photo-first step builder. Add photos or PDF pages, one line per step, publish. */
export function Editor(props: {
  sopId: string;
  versionId: string;
  version: number;
  canPublish: boolean;
  inReview: boolean;
  machines: { id: string; name: string }[];
  initial: Omit<Form, "steps"> & { steps: Omit<Step, "key">[] };
}) {
  const { sopId, machines } = props;
  const router = useRouter();
  const [form, setForm] = useState<Form>(() => ({ ...props.initial, steps: props.initial.steps.length ? props.initial.steps.map((s) => ({ ...blank(), ...s })) : [blank()] }));
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [marking, setMarking] = useState<{ key: number; photoId: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const edits = useRef(0);
  const { steps } = form;

  const change = (f: (x: Form) => Form) => {
    edits.current++;
    setDirty(true);
    setMsg(null);
    setForm(f);
  };
  const set = (patch: Partial<Form>) => change((f) => ({ ...f, ...patch }));
  const upd = (key: number, patch: Partial<Step>) => change((f) => ({ ...f, steps: f.steps.map((x) => (x.key === key ? { ...x, ...patch } : x)) }));
  const move = (i: number, d: number) =>
    change((f) => {
      const n = [...f.steps];
      const [x] = n.splice(i, 1);
      n.splice(i + d, 0, x);
      return { ...f, steps: n };
    });

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Run an upload or save, showing progress and a plain message if it fails. */
  const work = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong. Try again." });
    } finally {
      setBusy(null);
    }
  };

  /** Each photo or PDF page becomes a new step. */
  const addFiles = (files: File[]) =>
    work("Reading…", async () => {
      const ids = await uploadSopPictures(await filesToPictures(files, setBusy), sopId, setBusy);
      change((f) => ({ ...f, steps: [...f.steps.filter((x) => !isEmpty(x)), ...ids.map((id) => blank(id))] }));
    });

  const setPhoto = (key: number, file: File) =>
    work("Uploading photo…", async () => {
      const [first] = await filesToPictures([file], setBusy);
      upd(key, { photoId: await uploadSopPicture(first, sopId) });
    });

  const save = (then: "save" | "review" | "publish", goTo?: string) =>
    work(then === "publish" ? "Publishing…" : "Saving…", async () => {
      const at = edits.current;
      const r = await saveSopDraft({ sopId, ...form, steps: form.steps.map(({ key: _key, ...s }) => s) }, then);
      if (!r.ok) throw new Error(r.message);
      if (edits.current === at) setDirty(false);
      if (goTo) return router.push(goTo);
      setMsg({ ok: true, text: then === "review" ? "Sent for review. A shop manager can publish it." : "Draft saved." });
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="sop-title">
            Title
          </label>
          <input id="sop-title" className="input text-lg" value={form.title} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="sop-type">
            Type
          </label>
          <select id="sop-type" className="input" value={form.type} onChange={(e) => set({ type: e.target.value as SopType })}>
            {SOP_TYPES.map((t) => (
              <option key={t} value={t}>
                {sopTypeLabel(t)}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end pb-2">
          <input type="checkbox" checked={form.requiresAck} onChange={(e) => set({ requiresAck: e.target.checked })} /> Qualified operators must confirm they read this version
        </label>
        {machines.length > 0 && (
          <details className="sm:col-span-2">
            <summary className="cursor-pointer font-semibold">
              Machines:{" "}
              {machines
                .filter((m) => form.machineIds.includes(m.id))
                .map((m) => m.name)
                .join(", ") || "none"}
            </summary>
            <div className="mt-2 grid gap-1 sm:grid-cols-3">
              {machines.map((m) => (
                <label key={m.id} className="flex min-h-[44px] items-center gap-2">
                  <input type="checkbox" checked={form.machineIds.includes(m.id)} onChange={(e) => set({ machineIds: e.target.checked ? [...form.machineIds, m.id] : form.machineIds.filter((x) => x !== m.id) })} /> {m.name}
                </label>
              ))}
            </div>
          </details>
        )}
        {props.version > 1 && (
          <div className="sm:col-span-2">
            <label className="label" htmlFor="sop-change">
              What changed in this version?
            </label>
            <input id="sop-change" className="input" value={form.changeNote} onChange={(e) => set({ changeNote: e.target.value })} />
          </div>
        )}
      </div>

      <label className={`floor-btn flex-col bg-raw text-white ${busy ? "opacity-60" : "cursor-pointer"}`}>
        <span>📷 Add photos or a PDF</span>
        <span className="text-base font-normal opacity-90">One step per photo or page</span>
        <input
          type="file"
          accept={SOP_FILE_ACCEPT}
          multiple
          className="hidden"
          disabled={!!busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) addFiles(files);
          }}
        />
      </label>

      {steps.map((s, i) => (
        <div key={s.key} className="card space-y-2" data-step={i + 1}>
          <div className="flex items-center justify-between">
            <b>Step {i + 1}</b>
            <div className="flex gap-1">
              <button className="btn-secondary" aria-label={`Move step ${i + 1} up`} onClick={() => move(i, -1)} disabled={i === 0}>
                ↑
              </button>
              <button className="btn-secondary" aria-label={`Move step ${i + 1} down`} onClick={() => move(i, 1)} disabled={i === steps.length - 1}>
                ↓
              </button>
              <button className="btn-secondary text-hold" onClick={() => change((f) => ({ ...f, steps: f.steps.filter((x) => x.key !== s.key) }))}>
                Delete
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex shrink-0 gap-2 sm:w-40 sm:flex-col">
              {s.photoId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/attachments/${s.photoId}`} alt={`Step ${i + 1}`} className="h-40 w-40 rounded-lg border border-slate-200 bg-white object-contain" />
              )}
              <div className="flex flex-col gap-1">
                {s.photoId && (
                  <button className="btn-secondary" disabled={!!busy} onClick={() => setMarking({ key: s.key, photoId: s.photoId! })}>
                    Mark up
                  </button>
                )}
                <label className={s.photoId ? "btn-secondary cursor-pointer" : "flex h-28 w-40 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed text-slate-500"}>
                  {s.photoId ? "Replace" : "+ photo"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={!!busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) setPhoto(s.key, f);
                    }}
                  />
                </label>
                {s.photoId && (
                  <button className="min-h-[44px] text-slate-600 underline" onClick={() => upd(s.key, { photoId: null })}>
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex gap-2">
                <textarea rows={2} aria-label={`Step ${i + 1} instruction`} className="input py-2 text-lg" placeholder={s.photoId ? "Instruction (optional with a picture)" : "One short instruction"} value={s.text} onChange={(e) => upd(s.key, { text: e.target.value })} />
                <VoiceButton onText={(t) => upd(s.key, { text: s.text ? `${s.text} ${t}` : t })} />
              </div>
              <input className="input" aria-label={`Step ${i + 1} key point`} placeholder="🔑 Key point (why it matters, what good looks like)" value={s.keyPoint} onChange={(e) => upd(s.key, { keyPoint: e.target.value })} />
              <input className="input border-red-300" aria-label={`Step ${i + 1} safety callout`} placeholder="⚠️ Safety callout (optional)" value={s.safety} onChange={(e) => upd(s.key, { safety: e.target.value })} />
              <input className="input" type="url" aria-label={`Step ${i + 1} video link`} placeholder="▶️ Video link, e.g. YouTube (optional)" value={s.videoUrl} onChange={(e) => upd(s.key, { videoUrl: e.target.value })} />
            </div>
          </div>
          <details>
            <summary className="cursor-pointer text-sm text-slate-600">Settings table ({s.settings.length})</summary>
            <div className="mt-2 space-y-1">
              {s.settings.map(([k, v], j) => (
                <div key={j} className="flex gap-1">
                  <input className="input" placeholder="Setting (e.g. Fence)" value={k} onChange={(e) => upd(s.key, { settings: s.settings.map((x, n) => (n === j ? [e.target.value, x[1]] : x)) })} />
                  <input className="input" placeholder="Value (e.g. 3-1/2 in)" value={v} onChange={(e) => upd(s.key, { settings: s.settings.map((x, n) => (n === j ? [x[0], e.target.value] : x)) })} />
                </div>
              ))}
              <button className="btn-secondary" onClick={() => upd(s.key, { settings: [...s.settings, ["", ""]] })}>
                + setting row
              </button>
            </div>
          </details>
        </div>
      ))}
      <button className="btn-secondary w-full" onClick={() => change((f) => ({ ...f, steps: [...f.steps, blank()] }))}>
        + Add step
      </button>

      {/* z-[61] and the bottom offset keep this above the floor-mode bar */}
      <div className="sticky bottom-0 z-[61] flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 py-3 [.floor_&]:bottom-[81px]">
        <button className="btn-secondary" onClick={() => save("save")} disabled={!!busy}>
          Save draft
        </button>
        <button className="btn-secondary" onClick={() => save("save", `/sops/${sopId}?v=${props.versionId}`)} disabled={!!busy}>
          Preview
        </button>
        {props.canPublish ? (
          <button className="btn bg-ready px-6" onClick={() => save("publish", `/sops/${sopId}?published=1`)} disabled={!!busy}>
            Publish
          </button>
        ) : (
          <button className="btn" onClick={() => save("review")} disabled={!!busy}>
            {props.inReview ? "Send for review again" : "Send for review"}
          </button>
        )}
        <span aria-live="polite" className={busy ? "font-semibold" : msg?.ok ? "text-green-700" : "font-semibold text-hold"}>
          {busy ?? msg?.text ?? ""}
        </span>
        {!busy && !msg && dirty && <span className="text-slate-500">Unsaved changes</span>}
      </div>

      {marking && (
        <PhotoMarkup
          src={`/api/attachments/${marking.photoId}`}
          onClose={() => setMarking(null)}
          onDone={async (dataUrl) => {
            upd(marking.key, { photoId: await uploadSopPicture(dataUrl, sopId) });
            setMarking(null);
          }}
        />
      )}
    </div>
  );
}
