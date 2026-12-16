import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Facility list for setting up a shared tablet (names only). */
export async function GET() {
  const rows = await db.facility.findMany({ where: { archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true } });
  return NextResponse.json(rows);
}
