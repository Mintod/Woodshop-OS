"use client";
import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { deviceId } from "@/lib/client/queue";

type Fac = { id: string; name: string; code: string };

/** Screen 1: PIN / badge sign-in for shared tablets, email + password for office. */
function LoginInner() {
  const params = useSearchParams();
  const next = params.get("next") || "/";
  const [mode, setMode] = useState<"pin" | "email">("pin");
  const [facilities, setFacilities] = useState<Fac[]>([]);
  const [facilityId, setFacilityId] = useState<string>("");
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/facilities")
      .then((r) => r.json())
      .then((f: Fac[]) => {
        setFacilities(f);
        const saved = localStorage.getItem("sos-facility");
        setFacilityId(saved && f.some((x) => x.id === saved) ? saved : f.length === 1 ? f[0].id : "");
      });
    if (localStorage.getItem("sos-login-mode") === "email") setMode("email");
  }, []);

  async function submitPin(p: string, badge?: string) {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/auth/pin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ facilityId, pin: badge ? undefined : p, badge, deviceId: deviceId() }),
    });
    const j = await r.json();
    setBusy(false);
    if (j.ok) window.location.href = next;
    else {
      setMsg(j.message);
      setPin("");
    }
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, deviceId: deviceId() }),
    });
    const j = await r.json();
    setBusy(false);
    if (j.ok) window.location.href = next;
    else setMsg(j.message);
  }

  const press = (k: string) => {
    if (busy) return;
    if (k === "⌫") return setPin((s) => s.slice(0, -1));
    if (k === "OK") return pin.length >= 4 && submitPin(pin);
    const n = (pin + k).slice(0, 6);
    setPin(n);
  };

  return (
    <div className="floor mx-auto flex min-h-screen max-w-md flex-col justify-center p-4">
      <h1 className="mb-1 text-center text-4xl font-black">
        Shop<span className="text-raw">OS</span>
      </h1>
      <div className="mb-4 flex justify-center gap-2">
        <button className={`rounded-lg px-4 py-2 font-semibold ${mode === "pin" ? "bg-raw text-white" : "bg-slate-200"}`} onClick={() => { setMode("pin"); localStorage.setItem("sos-login-mode", "pin"); }}>
          Shop tablet (PIN)
        </button>
        <button className={`rounded-lg px-4 py-2 font-semibold ${mode === "email" ? "bg-raw text-white" : "bg-slate-200"}`} onClick={() => { setMode("email"); localStorage.setItem("sos-login-mode", "email"); }}>
          Office (email)
        </button>
      </div>
      {msg && <p className="mb-3 rounded-lg bg-red-100 p-3 text-center font-semibold text-hold">{msg}</p>}
      {mode === "pin" ? (
        <>
          <label className="label">This tablet is at</label>
          <select
            className="input mb-4 text-lg"
            value={facilityId}
            onChange={(e) => {
              setFacilityId(e.target.value);
              localStorage.setItem("sos-facility", e.target.value);
            }}
          >
            <option value="">Pick facility…</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <div className="mb-3 flex h-16 items-center justify-center gap-3 rounded-xl border-2 border-slate-300 bg-white">
            {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
              <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? "bg-slate-900" : "bg-slate-200"}`} />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"].map((k) => (
              <button
                key={k}
                disabled={!facilityId}
                className={`min-h-[76px] rounded-xl text-3xl font-bold disabled:opacity-40 ${k === "OK" ? "bg-ready text-white" : "border-2 border-slate-300 bg-white active:bg-slate-200"}`}
                onClick={() => press(k)}
              >
                {k}
              </button>
            ))}
          </div>
          <BadgeEntry disabled={!facilityId} onBadge={(b) => submitPin("", b)} />
        </>
      ) : (
        <form onSubmit={submitEmail} className="space-y-3">
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="floor-btn bg-raw text-white" disabled={busy}>
            Sign in
          </button>
        </form>
      )}
    </div>
  );
}

/** Badge sign-in: scan the EMP QR with the camera, or a USB/Bluetooth scanner types it in. */
function BadgeEntry({ onBadge, disabled }: { onBadge: (code: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  if (!open)
    return (
      <button disabled={disabled} className="mt-3 min-h-[56px] w-full rounded-xl bg-slate-200 font-semibold disabled:opacity-40" onClick={() => setOpen(true)}>
        🪪 Sign in with badge
      </button>
    );
  return (
    <div className="mt-3 space-y-2">
      <CameraBadge onCode={onBadge} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code) onBadge(code);
        }}
        className="flex gap-2"
      >
        <input className="input" autoFocus placeholder="or type badge code (EMP-…)" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn">Go</button>
      </form>
    </div>
  );
}

function CameraBadge({ onCode }: { onCode: (c: string) => void }) {
  const [S, setS] = useState<null | React.ComponentType<{ onScan: (c: string) => void }>>(null);
  useEffect(() => {
    import("@/components/Scanner").then((m) => setS(() => m.Scanner));
  }, []);
  return S ? <S onScan={onCode} /> : null;
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
