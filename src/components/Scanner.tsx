"use client";
import { useEffect, useId, useRef, useState } from "react";

/**
 * Browser camera QR scanner (QR-7). Works on phone, tablet and laptop webcam with no app
 * install. Uses the native BarcodeDetector where the browser has one.
 */
export function Scanner({ onScan, paused }: { onScan: (text: string) => void; paused?: boolean }) {
  const id = useId().replace(/:/g, "");
  const last = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const cb = useRef(onScan);
  cb.current = onScan;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    let cancelled = false;
    (async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (cancelled) return;
      scanner = new Html5Qrcode(`qr-${id}`, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false,
      });
      try {
        await scanner.start(
          { facingMode: "environment" },
          { fps: 12, qrbox: (w, h) => ({ width: Math.floor(Math.min(w, h) * 0.7), height: Math.floor(Math.min(w, h) * 0.7) }) },
          (text) => {
            if (pausedRef.current) return;
            const now = Date.now();
            // ignore the same code for 2.5 s so one bin isn't scanned twice by accident
            if (text === last.current.text && now - last.current.at < 2500) return;
            last.current = { text, at: now };
            if (navigator.vibrate) navigator.vibrate(60);
            cb.current(text);
          },
          () => {},
        );
      } catch (e) {
        setError(String((e as Error)?.message ?? e).includes("Permission") ? "Camera permission was denied. Allow the camera in the browser settings, or type the code below." : "Camera not available. Type the code below.");
      }
    })();
    return () => {
      cancelled = true;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
  }, [id]);

  return (
    <div>
      <div id={`qr-${id}`} className="mx-auto aspect-square w-full max-w-md overflow-hidden rounded-2xl bg-black" />
      {error && <p className="mt-2 rounded-lg bg-amber-100 p-3 text-amber-900">{error}</p>}
    </div>
  );
}
