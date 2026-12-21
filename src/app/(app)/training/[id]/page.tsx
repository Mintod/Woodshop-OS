import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { trainingData } from "@/lib/training";
import { ALONE, LEVELS } from "@/lib/trainingLevels";
import { Shell, PageTitle } from "@/components/Shell";
import { removeSkill, saveSkill } from "../actions";
import { LevelSelect } from "../LevelSelect";

/** One skill: who can cover it, best first, and its settings. */
export default async function SkillPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; err?: string }> }) {
  const user = await requireUser("training.view");
  const manage = user.perms.has("training.manage");
  if (!manage && !user.perms.has("dashboard.view")) notFound(); // others see their own skills on /training
  const { id } = await params;
  const sp = await searchParams;
  const { skills, people } = await trainingData(db, user.facilityId);
  const s = skills.find((x) => x.id === id);
  if (!s) notFound();
  const sops = manage ? await db.sop.findMany({ where: { companyId: user.companyId, archivedAt: null, OR: [{ facilityId: user.facilityId }, { facilityId: null }] }, orderBy: { title: "asc" }, select: { id: true, title: true } }) : [];
  const linked = manage ? (await db.skill.findUniqueOrThrow({ where: { id } })).sopId : null;
  const rows = people.map((p) => ({ ...p, level: s.levels.get(p.id)?.level ?? 0, wants: !!s.levels.get(p.id)?.wantsToLearn })).sort((a, b) => b.level - a.level || Number(b.wants) - Number(a.wants));
  return (
    <Shell user={user}>
      <PageTitle
        sub={`${s.able.length} can do it on their own, ${s.requiredPeople} needed`}
        actions={
          <Link href="/training" className="btn-secondary">
            Back to training
          </Link>
        }
      >
        {s.name}
      </PageTitle>
      {sp.saved && <p className="mb-3 rounded-lg bg-green-100 p-3 text-green-900">Saved.</p>}
      {sp.err && <p className="mb-3 rounded-lg bg-red-100 p-3 text-red-900">Another skill already has that name, or had it before it was removed.</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <section className="card">
          <h2 className="mb-2 text-xl font-bold">Who can cover</h2>
          <ul className="divide-y">
            {rows.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <span className={p.level >= ALONE ? "text-lg font-bold" : "text-lg"}>
                  {p.name}
                  {p.wants && <span className="ml-2 text-sm font-normal text-slate-600">🙋 wants to learn</span>}
                </span>
                {manage ? (
                  <LevelSelect wide skillId={s.id} userId={p.id} level={p.level} wants={false} label={p.name} />
                ) : (
                  <span>
                    {LEVELS[p.level].icon} {LEVELS[p.level].label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-4">
          {s.sop && (
            <Link href={`/sops/${s.sop.id}`} className="card block font-semibold text-raw underline">
              📘 {s.sop.title}
            </Link>
          )}
          {s.machineId && (
            <p className="card text-sm">
              Linked to a machine. Levels here also set &quot;Who can run it&quot; on the{" "}
              <Link href={`/machines/${s.machineId}`} className="font-semibold text-raw underline">
                machine page
              </Link>
              .
            </p>
          )}
          {manage && (
            <form action={saveSkill} className="card space-y-3">
              <h2 className="text-xl font-bold">Skill settings</h2>
              <input type="hidden" name="id" value={s.id} />
              <label className="block">
                <span className="label">Name</span>
                <input name="name" required maxLength={60} defaultValue={s.name} className="input" />
              </label>
              <label className="block">
                <span className="label">How many people should be able to do it?</span>
                <input name="requiredPeople" type="number" min={1} max={99} required defaultValue={s.requiredPeople} className="input" />
              </label>
              <label className="block">
                <span className="label">SOP to learn from</span>
                <select name="sopId" defaultValue={linked ?? ""} className="input">
                  <option value="">None</option>
                  {sops.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn w-full">Save</button>
              <button formAction={removeSkill} formNoValidate className="btn-secondary w-full">
                Remove from the matrix
              </button>
            </form>
          )}
        </div>
      </div>
    </Shell>
  );
}
