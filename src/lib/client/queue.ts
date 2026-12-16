"use client";
import { get, set } from "idb-keyval";

/**
 * Offline action queue (QR-12). Actions are saved in IndexedDB with a client UUID and the
 * device time, then replayed in order when the connection returns. The server ignores
 * replays it has already processed (DAT-4).
 */
export type QueuedAction = { clientId: string; type: string; payload: unknown; deviceTime: string };
export type ActionResponse = { ok: boolean; message: string; data?: Record<string, unknown>; queued?: boolean; duplicate?: boolean };

const KEY = "sos-action-queue";
const listeners = new Set<(n: number) => void>();

export function deviceId(): string {
  if (typeof window === "undefined") return "";
  let d = localStorage.getItem("sos-device-id");
  if (!d) {
    d = crypto.randomUUID();
    localStorage.setItem("sos-device-id", d);
  }
  return d;
}

async function readQueue(): Promise<QueuedAction[]> {
  return ((await get(KEY)) as QueuedAction[] | undefined) ?? [];
}
async function writeQueue(q: QueuedAction[]) {
  await set(KEY, q);
  listeners.forEach((l) => l(q.length));
}

export function onQueueChange(fn: (n: number) => void) {
  listeners.add(fn);
  readQueue().then((q) => fn(q.length));
  return () => listeners.delete(fn);
}

async function send(a: QueuedAction, offline: boolean): Promise<Response> {
  return fetch("/api/actions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...a, offline }),
  });
}

/** Run a floor action now, or queue it if the network is down. */
export async function postAction(type: string, payload: unknown): Promise<ActionResponse> {
  const a: QueuedAction = { clientId: crypto.randomUUID(), type, payload, deviceTime: new Date().toISOString() };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await writeQueue([...(await readQueue()), a]);
    return { ok: true, queued: true, message: "Saved offline. It will send when Wi-Fi is back." };
  }
  try {
    const res = await send(a, false);
    if (res.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
      return { ok: false, message: "Signed out" };
    }
    return (await res.json()) as ActionResponse;
  } catch {
    await writeQueue([...(await readQueue()), a]);
    return { ok: true, queued: true, message: "Saved offline. It will send when Wi-Fi is back." };
  }
}

let syncing = false;
/** Replay the queue in order. Stops at the first network failure; drops actions the server rejects. */
export async function syncQueue(): Promise<{ sent: number; failed: string[] }> {
  if (syncing) return { sent: 0, failed: [] };
  syncing = true;
  const failed: string[] = [];
  let sent = 0;
  try {
    let q = await readQueue();
    while (q.length) {
      const a = q[0];
      let res: Response;
      try {
        res = await send(a, true);
      } catch {
        break; // still offline
      }
      if (res.status === 401) break; // need to sign in again; keep the queue
      if (!res.ok && res.status >= 500) break;
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        failed.push(`${a.type}: ${body.message ?? res.status}`);
      } else sent++;
      q = (await readQueue()).filter((x) => x.clientId !== a.clientId);
      await writeQueue(q);
    }
  } finally {
    syncing = false;
  }
  return { sent, failed };
}
