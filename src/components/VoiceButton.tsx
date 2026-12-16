"use client";
import { useEffect, useState } from "react";

type SR = { start: () => void; stop: () => void; lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void };

/** UI-5: voice-to-text on note fields, where the browser supports it. */
export function VoiceButton({ onText }: { onText: (t: string) => void }) {
  const [listening, setListening] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const W = mounted ? (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }) : null;
  const Impl = W?.SpeechRecognition ?? W?.webkitSpeechRecognition;
  if (!Impl) return null;
  return (
    <button
      type="button"
      className={`min-h-[64px] min-w-[64px] rounded-xl border-2 px-4 text-lg font-semibold ${listening ? "border-hold bg-red-50 text-hold" : "border-slate-300 bg-white"}`}
      onClick={() => {
        const r = new Impl();
        r.lang = "en-US";
        r.interimResults = false;
        r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(" "));
        r.onend = () => setListening(false);
        r.onerror = () => setListening(false);
        setListening(true);
        r.start();
      }}
    >
      🎤 {listening ? "Listening…" : "Speak"}
    </button>
  );
}

export function NoteField({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <div className="flex items-start gap-2">
      <textarea
        className="min-h-[64px] w-full rounded-xl border-2 border-slate-300 p-3 text-floor"
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <VoiceButton onText={(t) => onChange(value ? `${value} ${t}` : t)} />
    </div>
  );
}
