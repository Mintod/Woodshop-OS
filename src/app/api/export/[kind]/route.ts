import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { ForbiddenError, requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canExport, exportSheets, isExport } from "@/lib/exports";
import { workbook } from "@/lib/xlsx";

/** Download a page's data as an Excel file. */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  try {
    const user = await requireApiUser();
    const { kind } = await params;
    if (!isExport(kind)) return NextResponse.json({ ok: false, message: "Nothing to export here" }, { status: 404 });
    if (!canExport(user.perms, kind)) throw new ForbiddenError("Your role can't export this");
    const { sheets, fileName } = await exportSheets(db, user, kind, Number(new URL(req.url).searchParams.get("days")));
    return new NextResponse(workbook(sheets), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${fileName}"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
