import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureDraft } from "@/lib/sop";
import { Shell, PageTitle } from "@/components/Shell";
import { Editor } from "./Editor";

/** SOP-4: Draft → In review → Published → Superseded. */
export default async function EditSop({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("sop.edit");
  const { id } = await params;
  const sop = await db.sop.findUnique({ where: { id }, include: { machines: true } });
  if (!sop || sop.companyId !== user.companyId) notFound();
  if (sop.archivedAt) redirect(`/sops/${sop.id}`);
  const [draft, machines] = await Promise.all([
    ensureDraft(db, sop.id, user.id),
    db.machine.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <Shell user={user} crumb={sop.title}>
      <PageTitle sub={`Editing v${draft.version}${draft.status === "IN_REVIEW" ? " (in review)" : ""}. ${draft.version > 1 ? "The published version stays live until you publish this one." : "Nobody else sees it until it's published."}`}>Edit SOP</PageTitle>
      <Editor
        key={draft.id}
        sopId={sop.id}
        versionId={draft.id}
        version={draft.version}
        canPublish={user.perms.has("sop.publish")}
        inReview={draft.status === "IN_REVIEW"}
        machines={machines}
        initial={{
          title: sop.title,
          type: sop.type,
          machineIds: sop.machines.map((m) => m.machineId),
          requiresAck: draft.requiresAck,
          changeNote: draft.changeNote ?? "",
          steps: draft.steps.map((s) => ({
            text: s.text,
            keyPoint: s.keyPoint ?? "",
            safety: s.safety ?? "",
            photoId: s.photoId,
            videoUrl: s.videoUrl ?? "",
            settings: (s.settings as [string, string][] | null) ?? [],
          })),
        }}
      />
    </Shell>
  );
}
