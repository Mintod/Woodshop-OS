import { cpSync } from "node:fs";

// Serve pdf.js's worker and image decoders ourselves, so uploading a PDF as an SOP works on
// shop Wi-Fi without a CDN. Copied on every dev start and build, so it always matches the package.
const pdfjs = new URL("./node_modules/pdfjs-dist/", import.meta.url);
const out = new URL("./public/pdfjs/", import.meta.url);
cpSync(new URL("legacy/build/pdf.worker.min.mjs", pdfjs), new URL("pdf.worker.min.mjs", out));
for (const dir of ["wasm/", "standard_fonts/"]) cpSync(new URL(dir, pdfjs), new URL(dir, out), { recursive: true });

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@prisma/client", "web-push", "bcryptjs"],
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
};
export default nextConfig;
