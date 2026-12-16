"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFlash } from "@/components/Flash";
import { NoteField } from "@/components/VoiceButton";

const CAUSES = ["Wear", "Operator error", "Setup", "Tooling", "Lubrication", "Electrical", "Dust / debris", "Unknown"];

/** MNT-5: completing a ticket records cause code, fix notes and labor time. */
export function CompleteForm({ ticketId }: { ticketId: string }) {
  const { run } = useFlash();
  const router = useRouter();
  const [cause, setCause] = useState("");
  const [notes, setNotes] = useState("");
  const [minutes, setMinutes] = useState("");
  return (
    <div className="card space-y-3">
      <h2 className="text-xl font-bold">Mark fixed</h2>
      <div className="flex flex-wrap gap-2">
        {CAUSES.map((c) => (
          <button key={c} className={`min-h-[48px] rounded-lg px-3 font-semibold ${cause === c ? "bg-raw text-white" : "border border-slate-300 bg-white"}`} onClick={() => setCause(c)}>
            {c}
          </button>
        ))}
      </div>
      <NoteField value={notes} onChange={setNotes} placeholder="What was done?" rows={2} />
      <div className="flex items-center gap-2">
        <label className="label mb-0">Labor minutes</label>
        <input className="input w-28" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} />
      </div>
      <button
        className="floor-btn bg-ready text-white"
        onClick={async () => {
          const r = await run("ticket.status", { ticketId, status: "COMPLETED", causeCode: cause || null, fixNotes: notes || null, laborMinutes: minutes ? Number(minutes) : null });
          if (r.ok) router.refresh();
        }}
      >
        Completed
      </button>
    </div>
  );
}
