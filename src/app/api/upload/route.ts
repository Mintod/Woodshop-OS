import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";

/** Photo upload (already downscaled on the device). Returns the attachment id. */
export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const { dataUrl, recordTable, recordId, caption } = (await req.json()) as { dataUrl: string; recordTable?: string; recordId?: string; caption?: string };
    const m = dataUrl?.match(/^data:(image\/[a-z+]+|application\/pdf);base64,(.+)$/);
    if (!m) return NextResponse.json({ ok: false, message: "Not an image" }, { status: 400 });
    const buf = Buffer.from(m[2], "base64");
    if (buf.byteLength > 8_000_000) return NextResponse.json({ ok: false, message: "File too large" }, { status: 413 });
    const att = await db.attachment.create({ data: { companyId: user.companyId, mime: m[1], data: buf, recordTable, recordId, caption, createdById: user.id } });
    return NextResponse.json({ ok: true, id: att.id });
  } catch (err) {
    return jsonError(err);
  }
}
