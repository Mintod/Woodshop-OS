import { NextResponse } from "next/server";
import { ForbiddenError } from "./auth";
import { ActionError } from "./actions";

export function jsonError(err: unknown) {
  if (err instanceof ForbiddenError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status === 403 && err.message === "Not signed in" ? 401 : 403 });
  if (err instanceof ActionError) return NextResponse.json({ ok: false, message: err.message }, { status: err.status });
  const e = err as { code?: string; message?: string };
  if (e?.code === "P2025") return NextResponse.json({ ok: false, message: "Record not found" }, { status: 404 });
  console.error(err);
  return NextResponse.json({ ok: false, message: "Something went wrong. Try again." }, { status: 500 });
}
