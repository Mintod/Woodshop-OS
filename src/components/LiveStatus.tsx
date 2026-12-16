"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { onQueueChange, syncQueue } from "@/lib/client/queue";

/**
 * Offline banner with queued-action count (QR-12), task badge, new-notification toast,
 * and service worker registration (QR-11).
 */
export function LiveStatus({ onTaskCount }: { onTaskCount?: boolean }) {
  const [queued, setQueued] = useState(0);
  const [online, setOnline] = useState(true);
  const [tasks, setTasks] = useState<number | null>(null);
  const [toast, setToast] = useState<{ title: string; url: string | null; urgent: boolean } | null>(null);
  const lastSeen = useRef<string | null>(null);

  useEffect(() => {
    setOnline(navigator.onLine);
    const off = onQueueChange(setQueued);
    const goOnline = () => {
      setOnline(true);
      syncQueue();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    syncQueue();
    const iv = window.setInterval(() => navigator.onLine && syncQueue(), 30_000);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").then(() => {
        // Warm the cache with this facility's scan pages once per hour
        const last = Number(localStorage.getItem("sos-warm") ?? 0);
        if (Date.now() - last > 3600_000) {
          fetch("/api/offline-manifest")
            .then((r) => (r.ok ? r.json() : []))
            .then((urls: string[]) => {
              navigator.serviceWorker.controller?.postMessage({ type: "warm", urls });
              localStorage.setItem("sos-warm", String(Date.now()));
            })
            .catch(() => {});
        }
      });
    }
    return () => {
      off();
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      clearInterval(iv);
    };
  }, []);

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      if (!navigator.onLine) return;
      try {
        const r = await fetch("/api/tasks/summary", { headers: { "x-sos-poll": "1" } });
        if (!r.ok) return;
        const j = (await r.json()) as { tasks: number; latest: { id: string; title: string; url: string | null; urgent: boolean } | null };
        if (stop) return;
        setTasks(j.tasks);
        if (j.latest && j.latest.id !== lastSeen.current) {
          if (lastSeen.current !== null) setToast({ title: j.latest.title, url: j.latest.url, urgent: j.latest.urgent });
          lastSeen.current = j.latest.id;
        }
      } catch {}
    };
    poll();
    const iv = window.setInterval(poll, 15_000);
    return () => {
      stop = true;
      clearInterval(iv);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <>
      {(!online || queued > 0) && (
        <div className={`sticky top-0 z-[70] px-4 py-2 text-center font-semibold ${online ? "bg-amber-200 text-amber-900" : "bg-slate-800 text-white"}`}>
          {online ? `Sending ${queued} saved action${queued === 1 ? "" : "s"}…` : `Offline. ${queued ? `${queued} action${queued === 1 ? "" : "s"} saved, ` : ""}will send when Wi-Fi is back.`}
        </div>
      )}
      {onTaskCount && tasks !== null && tasks > 0 && <span className="sr-only">{tasks} open tasks</span>}
      <TaskBadgePortal count={tasks} />
      {toast && (
        <Link
          href={toast.url ?? "/tasks"}
          className={`fixed right-3 top-3 z-[95] max-w-sm rounded-xl px-4 py-3 font-semibold shadow-2xl ${toast.urgent ? "bg-hold text-white" : "bg-slate-900 text-white"}`}
          onClick={() => setToast(null)}
        >
          🔔 {toast.title}
        </Link>
      )}
    </>
  );
}

/** Writes the task count into any element with data-task-badge. */
function TaskBadgePortal({ count }: { count: number | null }) {
  useEffect(() => {
    document.querySelectorAll<HTMLElement>("[data-task-badge]").forEach((el) => {
      el.textContent = count ? String(count) : "";
      el.style.display = count ? "inline-flex" : "none";
    });
  }, [count]);
  return null;
}
