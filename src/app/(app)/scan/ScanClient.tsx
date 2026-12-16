"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Scanner } from "@/components/Scanner";
import { postAction } from "@/lib/client/queue";

function normalize(input: string) {
  let s = input.trim();
  const m = s.match(/\/s\/([A-Za-z]+-[A-Za-z0-9-]+)/);
  if (m) s = m[1];
  return s.toUpperCase().replace(/\s+/g, "");
}

type Mode = "open" | "restock" | "signal";

/** Screen 2: camera scanner, continuous mode (QR-7), manual short-ID entry. */
export function ScanClient({ canRestock }: { canRestock: boolean }) {
  const router = useRouter();
  const [manual, setManual] = useState("");
  const [mode, setMode] = useState<Mode>("open");
  const [log, setLog] = useState<{ code: string; ok: boolean; msg: string }[]>([]);

  const go = async (raw: string) => {
    const code = normalize(raw);
    if (!code) return;
    if (mode === "open") {
      router.push(`/s/${code}`);
      return;
    }
    const r = await postAction(mode === "restock" ? "bin.restock" : "bin.signal", { code });
    setLog((l) => [{ code, ok: r.ok, msg: r.message }, ...l].slice(0, 50));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {([
          ["open", "Open record"],
          ...(canRestock ? [["restock", "Restock bins"]] : []),
          ["signal", "Mark bins empty"],
        ] as [Mode, string][]).map(([k, l]) => (
          <button key={k} className={`min-h-[64px] rounded-xl text-lg font-bold ${mode === k ? "bg-raw text-white" : "border-2 border-slate-300 bg-white"}`} onClick={() => setMode(k)}>
            {l}
          </button>
        ))}
      </div>
      {mode !== "open" && <p className="rounded-lg bg-blue-50 p-3 text-raw">Continuous mode: every bin you scan is marked {mode === "restock" ? "restocked" : "empty"} right away. Scan the next one when you hear the beep or feel the buzz.</p>}
      <Scanner onScan={go} />
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go(manual);
          setManual("");
        }}
      >
        <input className="input min-h-[64px] text-xl uppercase" placeholder="Type code, e.g. BIN-7KQ2M" value={manual} onChange={(e) => setManual(e.target.value)} />
        <button className="btn min-h-[64px] px-6 text-lg">Go</button>
      </form>
      {log.length > 0 && (
        <ul className="space-y-2">
          {log.map((l, i) => (
            <li key={i} className={`rounded-xl p-3 font-semibold ${l.ok ? "bg-green-100 text-green-900" : "bg-red-100 text-hold"}`}>
              {l.ok ? "✓" : "!"} {l.code}: {l.msg}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
