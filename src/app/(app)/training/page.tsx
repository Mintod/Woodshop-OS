import Link from "next/link";
import type { SessionUser } from "@/lib/auth";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { trainingData, type TrainingSkill } from "@/lib/training";
import { ALONE, LEVELS } from "@/lib/trainingLevels";
import { Shell, PageTitle } from "@/components/Shell";
import { ExportLink } from "@/components/ExportLink";
import { Empty, Pill } from "@/components/ui";
import { addSkill, startMatrix, wantToLearn } from "./actions";
import { LevelSelect } from "./LevelSelect";

type Person = { id: string; name: string };

/** Training matrix: leads see everyone and where cover is thin; everyone sees their own skills. */
export default async function TrainingPage() {
  const user = await requireUser("training.view");
  const { skills, people } = await trainingData(db, user.facilityId);
  const manage = user.perms.has("training.manage");
  const seeAll = manage || user.perms.has("dashboard.view");
  return (
    <Shell user={user}>
      <PageTitle sub={seeAll ? "Who can do what, and where you need a backup" : "What you can do, and what you want to learn next"} actions={skills.length > 0 && <ExportLink user={user} kind="training" />}>Training</PageTitle>
      {skills.length === 0 ? (
        <>
          <Empty>No skills in the matrix yet.{manage ? "" : " A lead or manager sets it up."}</Empty>
          {manage && (
            <form action={startMatrix} className="mt-4">
              <button className="btn min-h-[60px] w-full text-lg sm:w-auto">Start with common shop skills and your machines</button>
              <p className="mt-2 text-sm text-slate-600">You can rename, add or remove any of them after.</p>
            </form>
          )}
        </>
      ) : (
        <>
          {seeAll && <Gaps skills={skills} people={people} />}
          {seeAll && <Matrix skills={skills} people={people} manage={manage} />}
          {seeAll ? (
            <details>
              <summary className="cursor-pointer py-2 text-lg font-bold">My own skills</summary>
              <Mine user={user} skills={skills} people={people} />
            </details>
          ) : (
            <Mine user={user} skills={skills} people={people} />
          )}
        </>
      )}
      {manage && (
        <form action={addSkill} className="card mt-6 flex max-w-xl flex-wrap items-end gap-2">
          <label className="flex-1">
            <span className="label">Add a skill</span>
            <input name="name" required maxLength={60} className="input" placeholder="Veneer pressing" />
          </label>
          <button className="btn">Add</button>
        </form>
      )}
    </Shell>
  );
}

function CoverPill({ s }: { s: TrainingSkill }) {
  const count = `${s.able.length} of ${s.requiredPeople}`;
  if (s.coverage === "ok") return <Pill cls="bg-green-100 text-green-900">✓ {count}</Pill>;
  return <Pill cls={s.coverage === "short" ? "bg-amber-100 text-amber-900" : "bg-red-100 text-red-900"}>⚠ {count}</Pill>;
}

function Gaps({ skills, people }: { skills: TrainingSkill[]; people: Person[] }) {
  const name = new Map(people.map((p) => [p.id, p.name]));
  const one = skills.filter((s) => s.able.length === 1);
  const none = skills.filter((s) => s.coverage === "none");
  const asks = skills.flatMap((s) => [...s.levels].filter(([, l]) => l.wantsToLearn).map(([id]) => ({ skill: s, who: name.get(id) })));
  const box = "card";
  return (
    <div className="mb-6 grid items-start gap-3 lg:grid-cols-3">
      <section className={box}>
        <h2 className="text-lg font-bold">Only one person can do it ({one.length})</h2>
        {one.length === 0 && <p className="text-slate-600">None.</p>}
        <ul>
          {one.map((s) => (
            <li key={s.id}>
              <Link href={`/training/${s.id}`} className="font-semibold text-raw underline">
                {s.name}
              </Link>
              : {name.get(s.able[0])}
            </li>
          ))}
        </ul>
      </section>
      <section className={box}>
        <h2 className="text-lg font-bold">Nobody yet ({none.length})</h2>
        {none.length === 0 && <p className="text-slate-600">None.</p>}
        <ul>
          {none.map((s) => (
            <li key={s.id}>
              <Link href={`/training/${s.id}`} className="font-semibold text-raw underline">
                {s.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className={box}>
        <h2 className="text-lg font-bold">🙋 Wants to learn ({asks.length})</h2>
        {asks.length === 0 && <p className="text-slate-600">Nobody has asked yet. People can ask from their own Training page.</p>}
        <ul>
          {asks.map((a) => (
            <li key={`${a.skill.id}-${a.who}`}>
              <b>{a.who}</b>: {a.skill.name}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Matrix({ skills, people, manage }: { skills: TrainingSkill[]; people: Person[]; manage: boolean }) {
  return (
    <section className="mb-8">
      <h2 className="text-xl font-bold">Everyone&apos;s skills</h2>
      <p className="mb-2 flex flex-wrap gap-x-4 text-sm text-slate-600">
        {LEVELS.map((l) => (
          <span key={l.level}>
            <b>{l.icon}</b> {l.label}
          </span>
        ))}
      </p>
      <div className="max-h-[75vh] overflow-auto rounded-xl border border-slate-200 bg-white">
        <table className="border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 min-w-[170px] bg-white p-2 text-left">Skill</th>
              <th className="sticky top-0 z-10 bg-white p-2 text-left">Able</th>
              {people.map((p) => (
                <th key={p.id} scope="col" className="sticky top-0 z-10 min-w-[130px] bg-white p-2">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {skills.map((s) => (
              <tr key={s.id}>
                <th scope="row" className="sticky left-0 z-10 bg-white p-2 text-left">
                  <Link href={`/training/${s.id}`} className="font-semibold text-raw underline">
                    {s.name}
                  </Link>
                </th>
                <td className="whitespace-nowrap p-2">
                  <CoverPill s={s} />
                </td>
                {people.map((p) => {
                  const l = s.levels.get(p.id);
                  const level = l?.level ?? 0;
                  return (
                    <td key={p.id}>
                      {manage ? (
                        <LevelSelect skillId={s.id} userId={p.id} level={level} wants={!!l?.wantsToLearn} label={`${p.name}, ${s.name}`} />
                      ) : (
                        <div className={`flex min-h-[48px] items-center justify-center rounded-lg px-2 font-semibold ${LEVELS[level].cls}`}>
                          {LEVELS[level].icon} {level ? LEVELS[level].label : ""}
                          {l?.wantsToLearn ? " 🙋" : ""}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Mine({ user, skills, people }: { user: SessionUser; skills: TrainingSkill[]; people: Person[] }) {
  const name = new Map(people.map((p) => [p.id, p.name]));
  if (!name.has(user.id)) return null; // company admins who don't work at this facility
  return (
    <section aria-label="My skills">
      <ul className="divide-y rounded-xl bg-white">
        {skills.map((s) => {
          const l = s.levels.get(user.id);
          const level = l?.level ?? 0;
          const teachers = s.able.filter((id) => id !== user.id).map((id) => name.get(id));
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-[200px] flex-1">
                <div className="text-lg font-bold">{s.name}</div>
                <div className="text-sm text-slate-600">
                  {LEVELS[level].mine ?? LEVELS[level].label}
                  {level < ALONE && teachers.length > 0 && ` · Ask ${teachers.slice(0, 3).join(" or ")}`}
                </div>
              </div>
              {s.sop && (
                <Link href={`/sops/${s.sop.id}`} className="btn-secondary min-h-[56px]">
                  📘 Read the SOP
                </Link>
              )}
              {level < ALONE && (
                <form action={wantToLearn}>
                  <input type="hidden" name="skillId" value={s.id} />
                  <input type="hidden" name="wants" value={l?.wantsToLearn ? "0" : "1"} />
                  <button aria-pressed={!!l?.wantsToLearn} className={`${l?.wantsToLearn ? "btn" : "btn-secondary"} min-h-[56px]`}>
                    {l?.wantsToLearn ? "🙋 Asked to learn" : "I want to learn this"}
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
