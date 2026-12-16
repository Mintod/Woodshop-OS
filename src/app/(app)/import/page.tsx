import { requireUser } from "@/lib/auth";
import { IMPORT_COLUMNS } from "@/lib/importer";
import { Shell, PageTitle } from "@/components/Shell";
import { ImportForm } from "./ImportForm";

/** Screen 23: CSV import. Import locations first, then items, machines and people. */
export default async function ImportPage() {
  const user = await requireUser("inventory.edit");
  return (
    <Shell user={user}>
      <PageTitle sub="Re-importing the same codes updates records instead of duplicating them. Import locations before items.">Import</PageTitle>
      <ImportForm columns={IMPORT_COLUMNS} />
    </Shell>
  );
}
