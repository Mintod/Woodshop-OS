import { requireUser } from "@/lib/auth";
import { Shell, PageTitle } from "@/components/Shell";
import { ScanClient } from "./ScanClient";

export default async function ScanPage() {
  const user = await requireUser("scan");
  return (
    <Shell user={user}>
      <PageTitle>Scan</PageTitle>
      <ScanClient canRestock={user.perms.has("kanban.restock")} />
    </Shell>
  );
}
