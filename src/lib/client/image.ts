"use client";

/** Downscale a photo on the device before upload (keeps shop Wi-Fi fast). */
export async function fileToDataUrl(file: File, maxSide = 1280, quality = 0.78): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export async function uploadPhoto(dataUrl: string, recordTable?: string, recordId?: string): Promise<string | null> {
  const res = await fetch("/api/upload", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dataUrl, recordTable, recordId }) });
  const j = (await res.json()) as { ok: boolean; id?: string };
  return j.ok ? j.id ?? null : null;
}
