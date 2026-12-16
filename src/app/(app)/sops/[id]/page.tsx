import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";
import { Pill } from "@/components/ui";
import { SopViewer } from "./SopViewer";
import { archiveSop } from "../actions";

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
  const shown = (sp.v && sop.versions.find((v) => v.id === sp.v)) || published || (user.perms.has("sop.edit") ? sop.versions[0] : undefined);
  const ack = shown ? await db.sopAck.findUnique({ where: { sopVersionId_userId: { sopVersionId: shown.id, userId: user.id } } }) : null;
  const edit = user.perms.has("sop.edit");
  return (
    <Shell user={user} andonContext={sop.machines[0] ? { machineId: sop.machines[0].machineId } : undefined}>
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
          edit && (
            <Link href={`/sops/${sop.id}/edit`} className="btn-secondary">
              Edit
            </Link>
          )
        }
      >
        {sop.title}
      </PageTitle>
      {sp.published && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Published.</p>}
      {shown?.status === "SUPERSEDED" && <p className="mb-3 rounded-lg bg-amber-100 p-3">This is an old version. {published && <Link href={`/sops/${sop.id}`} className="underline">Open the current one.</Link>}</p>}
      {shown ? (
        <SopViewer
          sopId={sop.id}
          versionId={shown.id}
          needsAck={shown.status === "PUBLISHED" && shown.requiresAck && !ack}
          steps={shown.steps.map((s) => ({ id: s.id, text: s.text, keyPoint: s.keyPoint, safety: s.safety, photoId: s.photoId, settings: (s.settings as [string, string][] | null) ?? null }))}
        />
      ) : (
        <p>Not published yet.</p>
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
            <form action={archiveSop} className="mt-4">
              <input type="hidden" name="sopId" value={sop.id} />
              <button className="btn-secondary text-hold">Archive SOP</button>
            </form>
          )}
        </details>
      )}
    </Shell>
  );
}
