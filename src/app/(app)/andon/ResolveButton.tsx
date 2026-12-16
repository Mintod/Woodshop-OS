"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFlash } from "@/components/Flash";

/** AND-6: resolving asks for a one-tap cause. */
export function ResolveButton({ andonId, causes }: { andonId: string; causes: string[] }) {
  const [open, setOpen] = useState(false);
  const { run } = useFlash();
  const router = useRouter();
  if (!open)
    return (
      <button className="btn bg-ready" onClick={() => setOpen(true)}>
        Resolve
      </button>
    );
  return (
    <div className="flex flex-wrap gap-1">
      {causes.map((c) => (
        <button
          key={c}
          className="btn-secondary"
          onClick={async () => {
            const r = await run("andon.resolve", { andonId, cause: c });
            if (r.ok) router.refresh();
          }}
        >
          {c}
        </button>
      ))}
    </div>
  );
}
