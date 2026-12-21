import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { qualityTypes } from "@/lib/quality";
import { facilitySettings } from "@/lib/settings";
import { Shell, PageTitle } from "@/components/Shell";
import { addQualityType, removeQualityType, saveHourlyCost } from "../actions";

/** Edit the lists people pick from, and the hourly cost used to rank problems. */
export default async function QualitySetup() {
  const user = await requireUser("quality.manage");
  const [types, f] = await Promise.all([qualityTypes(db, user.companyId, user.facilityId), db.facility.findUniqueOrThrow({ where: { id: user.facilityId } })]);
  const cost = facilitySettings(f.settings).qualityHourlyCost;
  return (
    <Shell user={user}>
      <PageTitle
        sub={user.facilityName}
        actions={
          <Link href="/quality" className="btn-secondary">
            Back to quality
          </Link>
        }
      >
        Quality setup
      </PageTitle>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {(
          [
            ["DEFECT", "Defects"],
            ["DOWNTIME", "Lost time"],
          ] as const
        ).map(([kind, title]) => (
          <section key={kind} className="card">
            <h2 className="mb-2 text-xl font-bold">{title}</h2>
            <ul className="mb-3 divide-y">
              {types
                .filter((t) => t.kind === kind)
                .map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 py-1">
                    {t.name}
                    <form action={removeQualityType}>
                      <input type="hidden" name="id" value={t.id} />
                      <button className="min-h-[44px] px-2 text-slate-600 underline" aria-label={`Remove ${t.name}`}>
                        Remove
                      </button>
                    </form>
                  </li>
                ))}
            </ul>
            <form action={addQualityType} className="flex gap-2">
              <input type="hidden" name="kind" value={kind} />
              <input name="name" required maxLength={60} className="input" placeholder="Add one" aria-label={`Add to ${title}`} />
              <button className="btn">Add</button>
            </form>
          </section>
        ))}
        <form action={saveHourlyCost} className="card space-y-3">
          <h2 className="text-xl font-bold">Cost of an hour</h2>
          <p className="text-sm text-slate-600">What an hour of shop labor costs you. With it, problems rank by dollars. Blank ranks them by time lost.</p>
          <label className="block">
            <span className="label">$ per hour</span>
            <input name="hourlyCost" type="number" inputMode="decimal" min={0.01} max={9999} step="any" className="input" defaultValue={cost ?? ""} />
          </label>
          <button className="btn-secondary w-full">Save</button>
        </form>
      </div>
    </Shell>
  );
}
