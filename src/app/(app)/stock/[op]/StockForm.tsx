"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NumberPad } from "@/components/NumberPad";
import { useFlash } from "@/components/Flash";

type Opt = { id: string; label: string };

/** Screen 11: number-pad quantity entry after a scan (take / count / receive / adjust / transfer). */
export function StockForm({
  op,
  itemId: initialItem,
  locationId,
  items,
  locations,
  uom,
  onHand,
}: {
  op: "take" | "count" | "receive" | "adjust" | "transfer";
  itemId: string | null;
  locationId: string;
  items: Opt[];
  locations: Opt[];
  uom: string;
  onHand: number;
}) {
  const { run } = useFlash();
  const router = useRouter();
  const [itemId, setItemId] = useState(initialItem ?? items[0]?.id ?? "");
  const [toLoc, setToLoc] = useState("");
  const [job, setJob] = useState("");
  const [note, setNote] = useState("");
  const [sign, setSign] = useState<1 | -1>(-1);

  const submit = async (n: number) => {
    let r;
    if (op === "take") r = await run("stock.take", { itemId, locationId, qty: n, jobRef: job || null });
    else if (op === "count") r = await run("stock.count", { itemId, locationId, counted: n });
    else if (op === "receive") r = await run("stock.receive", { itemId, locationId, qty: n, note: note || null });
    else if (op === "adjust") r = await run("stock.adjust", { itemId, locationId, qty: sign * n, note: note || "Adjustment" });
    else r = await run("stock.transfer", { itemId, fromLocationId: locationId, toLocationId: toLoc, qty: n });
    if (r.ok) router.back();
  };

  return (
    <div className="space-y-4">
      {!initialItem && (
        <div>
          <label className="label">Item</label>
          <select className="input min-h-[64px] text-lg" value={itemId} onChange={(e) => setItemId(e.target.value)}>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {op === "take" && (
        <div>
          <label className="label">For job (optional)</label>
          <input className="input min-h-[56px]" inputMode="numeric" placeholder="Job number" value={job} onChange={(e) => setJob(e.target.value)} />
        </div>
      )}
      {op === "transfer" && (
        <div>
          <label className="label">Move to</label>
          <select className="input min-h-[64px] text-lg" value={toLoc} onChange={(e) => setToLoc(e.target.value)}>
            <option value="">Pick location…</option>
            {locations.filter((l) => l.id !== locationId).map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {op === "adjust" && (
        <div className="grid grid-cols-2 gap-2">
          <button className={`min-h-[64px] rounded-xl text-lg font-bold ${sign === -1 ? "bg-hold text-white" : "bg-slate-200"}`} onClick={() => setSign(-1)}>
            Remove
          </button>
          <button className={`min-h-[64px] rounded-xl text-lg font-bold ${sign === 1 ? "bg-ready text-white" : "bg-slate-200"}`} onClick={() => setSign(1)}>
            Add
          </button>
        </div>
      )}
      {(op === "adjust" || op === "receive") && (
        <div>
          <label className="label">{op === "adjust" ? "Reason" : "Note (optional)"}</label>
          <input className="input min-h-[56px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder={op === "adjust" ? "e.g. damaged, found extra" : "PO or packing slip #"} />
        </div>
      )}
      {op === "count" && <p className="text-slate-600">System says {onHand} {uom}. Enter what you count.</p>}
      <NumberPad
        unit={uom}
        allowDecimal
        presets={op === "count" ? [] : [1, 5, 10]}
        submitLabel={{ take: "Take", count: "Save count", receive: "Receive", adjust: "Save adjustment", transfer: "Move" }[op]}
        onSubmit={(n) => (op === "transfer" && !toLoc ? alert("Pick where it's going") : submit(n))}
      />
    </div>
  );
}
