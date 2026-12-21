"use client";
import { fileToDataUrl, uploadPhoto } from "./image";

/** File picker filter for SOP documents and photos. */
export const SOP_FILE_ACCEPT = "image/*,application/pdf,.pdf";
const MAX_PAGES = 60;
const PAGE_MAX_SIDE = 2000; // sharp enough to read a printed page when zoomed in

const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

/** Draw every page of a PDF as a picture, so it opens on any shop tablet without a PDF viewer. */
async function pdfToDataUrls(file: File, onProgress: (msg: string) => void): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: "/pdfjs/wasm/", standardFontDataUrl: "/pdfjs/standard_fonts/" });
  try {
    const doc = await task.promise.catch((e: { name?: string }) => {
      throw new Error(e?.name === "PasswordException" ? `${file.name} is password protected. Save a copy without the password and try again.` : `${file.name} couldn't be read as a PDF.`);
    });
    if (doc.numPages > MAX_PAGES) throw new Error(`${file.name} has ${doc.numPages} pages. The limit is ${MAX_PAGES}, so split it into smaller SOPs.`);
    const out: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress(`Reading page ${n} of ${doc.numPages}…`);
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PAGE_MAX_SIDE / Math.max(base.width, base.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      out.push(canvas.toDataURL("image/jpeg", 0.82));
      canvas.width = canvas.height = 0; // iPads run out of canvas memory otherwise
      page.cleanup();
    }
    return out;
  } finally {
    await task.destroy();
  }
}

/** Turn chosen files (PDFs and photos) into pictures, in order. One picture becomes one step. */
export async function filesToPictures(files: File[], onProgress: (msg: string) => void): Promise<string[]> {
  const out: string[] = [];
  for (const f of files) {
    if (isPdf(f)) out.push(...(await pdfToDataUrls(f, onProgress)));
    else if (/\.(docx?|odt|rtf|pages|pptx?|xlsx?)$/i.test(f.name)) throw new Error(`${f.name} needs to be a PDF first. Open it, choose Save as PDF, then upload the PDF.`);
    else {
      onProgress(`Reading ${f.name}…`);
      out.push(
        await fileToDataUrl(f, 1600).catch(() => {
          throw new Error(`${f.name} isn't a photo or PDF this device can read.`);
        }),
      );
    }
  }
  return out;
}

export async function uploadSopPicture(dataUrl: string, sopId: string): Promise<string> {
  const id = await uploadPhoto(dataUrl, "Sop", sopId).catch(() => null);
  if (!id) throw new Error("The upload didn't go through. Check the Wi-Fi and try again.");
  return id;
}

export async function uploadSopPictures(pictures: string[], sopId: string, onProgress: (msg: string) => void): Promise<string[]> {
  const ids: string[] = [];
  for (const [i, p] of pictures.entries()) {
    onProgress(`Uploading ${i + 1} of ${pictures.length}…`);
    ids.push(await uploadSopPicture(p, sopId));
  }
  return ids;
}
