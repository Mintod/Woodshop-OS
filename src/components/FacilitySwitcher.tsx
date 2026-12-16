"use client";

/** ORG-2: switch facility with one tap. */
export function FacilitySwitcher({ current, facilities }: { current: string; facilities: { id: string; name: string }[] }) {
  if (facilities.length < 2) return <span className="font-semibold">{facilities[0]?.name}</span>;
  return (
    <select
      className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-2 font-semibold"
      value={current}
      onChange={async (e) => {
        await fetch("/api/auth/facility", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ facilityId: e.target.value }) });
        window.location.href = "/";
      }}
    >
      {facilities.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </select>
  );
}

export function SignOutButton({ className }: { className?: string }) {
  return (
    <button
      className={className ?? "min-h-[44px] rounded-lg px-3 text-slate-600 underline"}
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        // Shared tablets: drop cached pages so the next person never sees them offline
        if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
        window.location.href = "/login";
      }}
    >
      Sign out
    </button>
  );
}
