import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureDraft } from "@/lib/sop";
import { Shell, PageTitle } from "@/components/Shell";
import { Editor } from "./Editor";
import { publishSop, submitForReview } from "../../actions";

/** SOP-4: Draft → In review → Published → Superseded. */
export default async function EditSop({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string }> }) {
  const user = await requireUser("sop.edit");
  const { id } = await params;
  const { submitted } = await searchParams;
  const sop = await db.sop.findUnique({ where: { id } });
  if (!sop || sop.companyId !== user.companyId) notFound();
  const draft = await ensureDraft(db, sop.id, user.id);
  return (
    <Shell user={user}>
      <PageTitle
        sub={`Editing v${draft.version} (${draft.status.toLowerCase().replace("_", " ")}). The published version stays live until you publish this one.`}
        actions={
          <Link href={`/sops/${sop.id}?v=${draft.id}`} className="btn-secondary">
            Preview
          </Link>
        }
      >
        Edit SOP
      </PageTitle>
      {submitted && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Sent for review. A shop manager can publish it.</p>}
      <Editor
        sopId={sop.id}
        title={sop.title}
        type={sop.type}
        requiresAck={draft.requiresAck}
        changeNote={draft.changeNote ?? ""}
        steps={draft.steps.map((s) => ({ text: s.text, keyPoint: s.keyPoint ?? "", safety: s.safety ?? "", photoId: s.photoId, settings: (s.settings as [string, string][] | null) ?? [] }))}
      />
      <div className="mt-6 flex flex-wrap gap-2">
        {draft.status === "DRAFT" && (
          <form action={submitForReview}>
            <input type="hidden" name="versionId" value={draft.id} />
            <button className="btn-secondary">Submit for review</button>
          </form>
        )}
        {user.perms.has("sop.publish") && (
          <form action={publishSop}>
            <input type="hidden" name="versionId" value={draft.id} />
            <button className="btn bg-ready">Publish v{draft.version}</button>
          </form>
        )}
      </div>
      <p className="mt-2 text-sm text-slate-500">Save the draft before publishing.</p>
    </Shell>
  );
}
