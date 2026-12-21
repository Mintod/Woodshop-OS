import crypto from "node:crypto";
import QRCode from "qrcode";
import type { QrType } from "@prisma/client";
import type { DbLike } from "./db";

/** Crockford base32 without I, L, O, U so short IDs are easy to read and type (QR-4). */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const QR_TYPE_TABLE: Record<QrType, string> = {
  BIN: "KanbanBin",
  ITM: "Item",
  LOC: "Location",
  RCK: "Location",
  REM: "Remnant",
  MCH: "Machine",
  WC: "WorkCenter",
  JOB: "WorkOrder",
  PRT: "Part",
  TOL: "Tool",
  EMP: "User",
  PKG: "Package",
  PO: "PurchaseOrder",
  AUD: "AuditArea",
  SOP: "Sop",
};

export function randomShortId(len = 5) {
  const bytes = crypto.randomBytes(len);
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[bytes[i] % 32];
  return s;
}

/** Normalize typed or scanned input: accepts a full URL (…/s/BIN-7KQ2M) or a bare code. */
export function normalizeCode(input: string): string {
  let s = input.trim();
  const m = s.match(/\/s\/([A-Za-z]+-[A-Za-z0-9-]+)/);
  if (m) s = m[1];
  s = s.toUpperCase().replace(/\s+/g, "");
  // Common misreads when typed by hand
  const [prefix, ...rest] = s.split("-");
  if (rest.length) s = `${prefix}-${rest.join("-").replace(/O/g, "0").replace(/[IL]/g, "1")}`;
  return s;
}

export function appUrl() {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = process.env.APP_URL || (vercel ? `https://${vercel}` : "http://localhost:3000");
  return url.replace(/\/$/, "");
}

export function qrUrl(shortId: string) {
  return `${appUrl()}/s/${shortId}`;
}

export async function qrSvg(shortId: string) {
  return QRCode.toString(qrUrl(shortId), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
}

/** Create (or return the existing active) QR code for a record. */
export async function ensureQr(tx: DbLike, companyId: string, type: QrType, recordId: string, fixedSuffix?: string) {
  const recordTable = QR_TYPE_TABLE[type];
  const existing = await tx.qrCode.findFirst({ where: { recordTable, recordId, type, status: "active" } });
  if (existing) return existing;
  for (let attempt = 0; attempt < 8; attempt++) {
    const suffix = fixedSuffix && attempt === 0 ? fixedSuffix.toUpperCase().replace(/[^A-Z0-9-]/g, "") : randomShortId();
    const shortId = `${type}-${suffix}`;
    const clash = await tx.qrCode.findUnique({ where: { shortId } });
    if (clash) continue;
    return tx.qrCode.create({ data: { companyId, shortId, type, recordTable, recordId } });
  }
  throw new Error("Could not allocate a unique QR short ID");
}

/** Replace a lost/damaged label: retire the old ID and point it at a new one (QR-6). */
export async function replaceQr(tx: DbLike, qrId: string) {
  const old = await tx.qrCode.findUniqueOrThrow({ where: { id: qrId } });
  await tx.qrCode.update({ where: { id: old.id }, data: { status: "retired" } });
  let shortId = "";
  for (;;) {
    shortId = `${old.type}-${randomShortId()}`;
    if (!(await tx.qrCode.findUnique({ where: { shortId } }))) break;
  }
  const fresh = await tx.qrCode.create({
    data: { companyId: old.companyId, shortId, type: old.type, recordTable: old.recordTable, recordId: old.recordId },
  });
  await tx.qrCode.update({ where: { id: old.id }, data: { replacedById: fresh.id } });
  return fresh;
}

export async function qrFor(tx: DbLike, recordTable: string, recordIds: string[]) {
  const rows = await tx.qrCode.findMany({ where: { recordTable, recordId: { in: recordIds }, status: "active" } });
  return new Map(rows.map((r) => [r.recordId, r.shortId]));
}
