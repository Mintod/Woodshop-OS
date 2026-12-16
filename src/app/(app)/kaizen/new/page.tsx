import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { KaizenForm } from "./KaizenForm";

export default async function NewKaizen() {
  const user = await requireUser("kaizen.submit");
  const depts = await db.department.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" } });
  return (
    <Shell user={user}>
      <PageTitle sub="Your team lead will answer within a week">I have an idea</PageTitle>
      <KaizenForm areas={depts.map((d) => d.name)} />
    </Shell>
  );
}
