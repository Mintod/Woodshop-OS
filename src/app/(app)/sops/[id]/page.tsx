import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { Pill } from "@/components/ui";
import { SopViewer } from "./SopViewer";
import { setSopActive } from "../actions";

export default async function SopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string; published?: string }> }) {
  const user = await requireUser("sop.view");
  const { id } = await params;
  const sp = await searchParams;
  const sop = await db.sop.findUnique({
    where: { id },
    include: { versions: { orderBy: { version: "desc" }, include: { steps: { orderBy: { sequence: "asc" } } } }, machines: { include: { machine: true } } },
  });
  if (!sop || sop.companyId !== user.companyId) notFound();
  const published = sop.versions.find((v) => v.status === "PUBLISHED");
  const edit = user.perms.has("sop.edit");
  // Drafts, old versions and inactive SOPs are for editors only, so the floor never follows the wrong one.
  const shown = edit ? sop.versions.find((v) => v.id === sp.v) ?? published ?? sop.versions[0] : sop.archivedAt ? undefined : published;
  const ack = shown ? await db.sopAck.findUnique({ where: { sopVersionId_userId: { sopVersionId: shown.id, userId: user.id } } }) : null;
  return (
    <Shell user={user} crumb={sop.title} andonContext={sop.machines[0] ? { machineId: sop.machines[0].machineId } : undefined}>
      <PageTitle
        sub={
          <span className="flex flex-wrap gap-1">
            {shown && <Pill cls={shown.status === "PUBLISHED" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}>v{shown.version} {shown.status.toLowerCase().replace("_", " ")}</Pill>}
            {sop.machines.map((m) => (
              <Link key={m.machineId} href={`/machines/${m.machineId}`}>
                <Pill cls="bg-slate-100">{m.machine.name}</Pill>
              </Link>
            ))}
            {ack && <Pill cls="bg-green-100 text-green-800">✓ you acknowledged</Pill>}
          </span>
        }
        actions={
          <>
            {user.perms.has("labels.print") && published && !sop.archivedAt && (
              <Link href={`/labels/print?type=SOP&format=5163&ids=${sop.id}`} target="_blank" className="btn-secondary">
                Print QR label
              </Link>
            )}
            {edit && !sop.archivedAt && (
              <Link href={`/sops/${sop.id}/edit`} className="btn-secondary">
                {shown && (shown.status === "DRAFT" || shown.status === "IN_REVIEW") ? "Keep editing" : "Edit"}
              </Link>
            )}
          </>
        }
      >
        {sop.title}
      </PageTitle>
      {sp.published && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Published.</p>}
      {edit && sop.archivedAt && <p className="mb-3 rounded-lg bg-amber-100 p-3">This SOP is inactive, so builders can&apos;t open it.</p>}
      {(shown?.status === "DRAFT" || shown?.status === "IN_REVIEW") && <p className="mb-3 rounded-lg bg-amber-100 p-3">This is a preview. Builders won&apos;t see it until it&apos;s published.</p>}
      {shown?.status === "SUPERSEDED" && <p className="mb-3 rounded-lg bg-amber-100 p-3">This is an old version. {published && <Link href={`/sops/${sop.id}`} className="underline">Open the current one.</Link>}</p>}
      {shown ? (
        <SopViewer
          sopId={sop.id}
          versionId={shown.id}
          needsAck={shown.status === "PUBLISHED" && shown.requiresAck && !ack}
          steps={shown.steps.map((s) => ({ id: s.id, text: s.text, keyPoint: s.keyPoint, safety: s.safety, photoId: s.photoId, settings: (s.settings as [string, string][] | null) ?? null, videoUrl: s.videoUrl }))}
        />
      ) : (
        <p className="text-lg">{sop.archivedAt ? "This SOP is no longer in use. Ask your team lead for the current one." : "This SOP isn't published yet."}</p>
      )}
      {edit && (
        <details className="mt-8">
          <summary className="cursor-pointer font-semibold">Version history</summary>
          <ul className="mt-2 space-y-1">
            {sop.versions.map((v) => (
              <li key={v.id}>
                <Link href={`/sops/${sop.id}?v=${v.id}`} className="text-raw underline">
                  v{v.version}
                </Link>{" "}
                {v.status.toLowerCase().replace("_", " ")} {v.publishedAt ? `· ${v.publishedAt.toLocaleDateString()}` : ""} {v.changeNote ? `· ${v.changeNote}` : ""}
              </li>
            ))}
          </ul>
          {user.perms.has("sop.publish") && (
            <form action={setSopActive} className="mt-4">
              <input type="hidden" name="sopId" value={sop.id} />
              <input type="hidden" name="active" value={sop.archivedAt ? "1" : "0"} />
              <button className={`btn-secondary ${sop.archivedAt ? "" : "text-hold"}`}>{sop.archivedAt ? "Make active again" : "Make inactive"}</button>
            </form>
          )}
        </details>
      )}
    </Shell>
  );
}
