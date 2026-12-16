"use client";
import { useState } from "react";

function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Turn on web push for this phone (NTF-1). On iPhone, add Shop OS to the Home Screen first. */
export function PushSetup({ enabled, publicKey, floor }: { enabled: boolean; publicKey: string; floor: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  if (!enabled) return <p className="text-sm text-slate-600">Push is off until VAPID keys are set on the server (see README).</p>;
  if (floor) return <p className="text-sm text-slate-600">Shared shop tablets don&apos;t get personal push. Sign in with email on your own phone to turn it on.</p>;
  return (
    <div className="space-y-2">
      <button
        className="btn"
        onClick={async () => {
          try {
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
              setMsg("This browser can't do push. On iPhone, tap Share → Add to Home Screen, open Shop OS from there, then try again.");
              return;
            }
            const perm = await Notification.requestPermission();
            if (perm !== "granted") {
              setMsg("Notifications were blocked. Allow them in the browser settings.");
              return;
            }
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(publicKey) });
            const r = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
            const j = await r.json();
            setMsg(j.ok ? "Push is on for this device." : j.message);
          } catch (e) {
            setMsg(String(e));
          }
        }}
      >
        Turn on notifications on this device
      </button>
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
