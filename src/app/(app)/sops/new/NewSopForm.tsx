"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SopType } from "@prisma/client";
import { SOP_FILE_ACCEPT, filesToPictures, uploadSopPictures } from "@/lib/client/sopFiles";
import { SOP_TYPES, sopTypeLabel } from "@/lib/sopTypes";
import { createSop, saveSopDraft } from "../actions";

/** Start an SOP: blank for writing steps, or from an uploaded PDF or photos (one step per page). */
export function NewSopForm({ machines }: { machines: { id: string; name: string }[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [type, setType] = useState<SopType>("OPERATING");
  const [machineId, setMachineId] = useState("");
  const [companyWide, setCompanyWide] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const created = useRef<string | null>(null); // reused if an upload fails and is tried again

  const start = async (files: File[]) => {
    setErr(null);
    const name = title.trim() || (files[0]?.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() ?? "");
    if (!name) return setErr("Give the SOP a title first.");
    setBusy("Starting…");
    try {
      const pictures = files.length ? await filesToPictures(files, setBusy) : [];
      const machineIds = machineId ? [machineId] : [];
      if (!created.current) {
        const r = await createSop({ title: name, type, machineIds, companyWide });
        if (!r.ok) throw new Error(r.message);
        created.current = r.id;
      }
      const sopId = created.current;
      if (pictures.length) {
        const ids = await uploadSopPictures(pictures, sopId, setBusy);
        const r = await saveSopDraft({ sopId, title: name, type, machineIds, requiresAck: false, changeNote: "", steps: ids.map((photoId) => ({ text: "", keyPoint: "", safety: "", photoId, videoUrl: "", settings: [] })) });
        if (!r.ok) throw new Error(r.message);
      }
      router.push(`/sops/${sopId}/edit`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(null);
    }
  };

  return (
    <div className="max-w-2xl space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="sop-title">
            Title
          </label>
          <input id="sop-title" className="input text-lg" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Half-blind dovetail setup: drawer boxes" />
        </div>
        <div>
          <label className="label" htmlFor="sop-type">
            Type
          </label>
          <select id="sop-type" className="input" value={type} onChange={(e) => setType(e.target.value as SopType)}>
            {SOP_TYPES.map((t) => (
              <option key={t} value={t}>
                {sopTypeLabel(t)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="sop-machine">
            Machine (optional)
          </label>
          <select id="sop-machine" className="input" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            <option value="">None</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" checked={companyWide} onChange={(e) => setCompanyWide(e.target.checked)} /> Share with all facilities
        </label>
      </div>
      {err && (
        <p role="alert" className="rounded-lg bg-red-100 p-3 text-red-900">
          {err}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <button className="floor-btn flex-col bg-raw text-white disabled:opacity-60" disabled={!!busy} onClick={() => start([])}>
          <span>✏️ Write it step by step</span>
          <span className="text-base font-normal opacity-90">Photos, instructions, safety notes</span>
        </button>
        <button className="floor-btn flex-col border-2 border-slate-300 bg-white disabled:opacity-60" disabled={!!busy} onClick={() => fileRef.current?.click()}>
          <span>📄 Upload a document</span>
          <span className="text-base font-normal opacity-90">PDF or photos of the pages</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={SOP_FILE_ACCEPT}
          multiple
          className="hidden"
          aria-label="Upload a document"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) start(files);
          }}
        />
      </div>
      <p aria-live="polite" className="text-lg font-semibold text-slate-700">
        {busy}
      </p>
      <p className="text-sm text-slate-500">Each page of the document becomes a step, and you can add notes to any page before publishing. For a Word document, choose Save as PDF in Word first.</p>
    </div>
  );
}
