"use client";
import { useState } from "react";
import type { ImportKind, ImportResult } from "@/lib/importer";
import { importCsv } from "./actions";

export function ImportForm({ columns }: { columns: Record<ImportKind, string> }) {
  const [kind, setKind] = useState<ImportKind>("locations");
  const [csv, setCsv] = useState("");
  const [res, setRes] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="card max-w-3xl space-y-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(columns) as ImportKind[]).map((k) => (
          <button key={k} className={kind === k ? "btn" : "btn-secondary"} onClick={() => setKind(k)}>
            {k === "audit" ? "Shop-walk findings" : k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>
      <p className="text-sm text-slate-600">
        First row must be headers: <code className="break-all">{columns[kind]}</code>
        {kind === "items" && " · location/min/max/on_hand are optional and set stock at this facility."}
        {kind === "users" && " · roles and groups are separated by | (e.g. Builder|Team lead)."}
        {kind === "audit" && " · rows with status issue or idea become improvement ideas."}
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setCsv(await f.text());
        }}
      />
      <textarea className="input min-h-[200px] py-2 font-mono text-xs" placeholder="…or paste CSV here" value={csv} onChange={(e) => setCsv(e.target.value)} />
      <button
        className="btn"
        disabled={!csv.trim() || busy}
        onClick={async () => {
          setBusy(true);
          setRes(await importCsv(kind, csv));
          setBusy(false);
        }}
      >
        {busy ? "Importing…" : "Import"}
      </button>
      {res && (
        <div className={`rounded-lg p-3 ${res.errors.length ? "bg-amber-100" : "bg-green-100"}`}>
          {res.created} created, {res.updated} updated.
          {res.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-sm">
              {res.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
