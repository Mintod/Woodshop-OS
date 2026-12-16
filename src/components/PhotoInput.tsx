"use client";
import { useRef, useState } from "react";
import { fileToDataUrl } from "@/lib/client/image";

/** Optional photo from the camera, downscaled on the device. Returns a data URL. */
export function PhotoInput({ value, onChange, label = "Add photo" }: { value: string | null; onChange: (v: string | null) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-3">
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          onChange(await fileToDataUrl(f));
          setBusy(false);
        }}
      />
      <button type="button" className="min-h-[64px] rounded-xl border-2 border-slate-300 bg-white px-5 text-lg font-semibold" onClick={() => ref.current?.click()}>
        📷 {busy ? "Processing…" : value ? "Retake photo" : label}
      </button>
      {value && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" className="h-16 w-16 rounded-lg object-cover" />
          <button type="button" className="min-h-[64px] px-3 text-slate-600 underline" onClick={() => onChange(null)}>
            Remove
          </button>
        </>
      )}
    </div>
  );
}
