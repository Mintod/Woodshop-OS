import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { qualityTypes } from "@/lib/quality";
import { Shell, PageTitle } from "@/components/Shell";
import { QualityForm } from "./QualityForm";

export default async function NewQualityEntry() {
  const user = await requireUser("quality.log");
  const [types, depts] = await Promise.all([
    qualityTypes(db, user.companyId, user.facilityId),
    db.department.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" } }),
  ]);
  return (
    <Shell user={user}>
      <PageTitle sub="This is about fixing the process, not blaming people">Log a problem</PageTitle>
      <QualityForm types={types.map((t) => ({ id: t.id, name: t.name, kind: t.kind }))} areas={depts.map((d) => ({ id: d.id, name: d.name }))} />
    </Shell>
  );
}
