import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { ReportForm } from "./ReportForm";

const GENERIC = ["Strange noise", "Not cutting clean", "Dust collection weak", "Guard / safety device broken", "Won't start", "Fence or table out of square"];

export default async function ReportIssue({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("maintenance.report");
  const { id } = await params;
  const m = await db.machine.findUnique({ where: { id } });
  if (!m || m.facilityId !== user.facilityId) notFound();
  return (
    <Shell user={user} crumb={m.name} andonContext={{ machineId: m.id }}>
      <PageTitle sub="Three quick questions">Report issue: {m.name}</PageTitle>
      <ReportForm machineId={m.id} commonIssues={m.commonIssues.length ? m.commonIssues : GENERIC} />
    </Shell>
  );
}
