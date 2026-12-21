import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { NewSopForm } from "./NewSopForm";

export default async function NewSop() {
  const user = await requireUser("sop.edit");
  const machines = await db.machine.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <Shell user={user}>
      <PageTitle sub="Write it here, or start from a document you already have. Nobody else sees it until you publish.">New SOP</PageTitle>
      <NewSopForm machines={machines} />
    </Shell>
  );
}
