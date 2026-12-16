"use server";
import { requireUser } from "@/lib/auth";
import { runImport, type ImportKind, type ImportResult } from "@/lib/importer";

export async function importCsv(kind: ImportKind, csv: string): Promise<ImportResult> {
  const user = await requireUser(kind === "users" ? "people.edit" : kind === "audit" ? "kaizen.review" : "inventory.edit");
  return runImport(user, kind, csv);
}
