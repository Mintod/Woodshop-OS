import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/qr";
import { facilitySettings } from "@/lib/settings";
import { ANDON_LABELS } from "@/lib/andon";
import { pushEnabled } from "@/lib/push";
import { Shell, PageTitle } from "@/components/Shell";
import { saveFacility, addFacility, saveDepartment, saveWorkCenter, archiveRecord, addGroup, addDisplay, revokeDisplay } from "./actions";
import { PushSetup } from "./PushSetup";

/** Screen 21: facilities, departments, work centers, responder groups, escalation times, displays. */
export default async function SettingsPage() {
  const user = await requireUser("settings.edit");
  const [facility, depts, wcs, groups, displays] = await Promise.all([
    db.facility.findUniqueOrThrow({ where: { id: user.facilityId } }),
    db.department.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" } }),
    db.workCenter.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, include: { department: true }, orderBy: { name: "asc" } }),
    db.group.findMany({ where: { facilityId: user.facilityId }, include: { _count: { select: { members: true } } }, orderBy: { name: "asc" } }),
    db.displayToken.findMany({ where: { facilityId: user.facilityId, revokedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  const s = facilitySettings(facility.settings);
  const GroupSelect = ({ name, value }: { name: string; value: string }) => (
    <select name={name} defaultValue={value} className="input">
      {groups.map((g) => (
        <option key={g.id} value={g.code}>
          {g.name}
        </option>
      ))}
    </select>
  );
  return (
    <Shell user={user}>
      <PageTitle sub={facility.name}>Settings</PageTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={saveFacility} className="card space-y-3 lg:col-span-2">
          <h2 className="text-xl font-bold">Facility, routing and escalation</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Name</label>
              <input name="name" className="input" defaultValue={facility.name} />
            </div>
            <div>
              <label className="label">Time zone</label>
              <input name="timeZone" className="input" defaultValue={facility.timeZone} />
            </div>
            <label className="flex items-center gap-2 self-end">
              <input type="checkbox" name="minMaxEnabled" defaultChecked={s.minMaxEnabled} /> Auto-request when stock hits min
            </label>
          </div>
          <h3 className="font-semibold">Who gets each andon call (AND-2)</h3>
          <div className="grid gap-3 sm:grid-cols-5">
            {(Object.keys(ANDON_LABELS) as (keyof typeof ANDON_LABELS)[]).map((k) => (
              <div key={k}>
                <label className="label">{ANDON_LABELS[k]}</label>
                <GroupSelect name={`andon_${k}`} value={s.andonGroups[k]} />
              </div>
            ))}
          </div>
          <h3 className="font-semibold">Who gets other tasks</h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="label">Kanban / restock</label>
              <GroupSelect name="kanbanGroup" value={s.kanbanGroup} />
            </div>
            <div>
              <label className="label">Machine issues (no responsible tech)</label>
              <GroupSelect name="maintenanceGroup" value={s.maintenanceGroup} />
            </div>
            <div>
              <label className="label">First escalation</label>
              <GroupSelect name="leadGroup" value={s.leadGroup} />
            </div>
            <div>
              <label className="label">Final escalation</label>
              <GroupSelect name="managerGroup" value={s.managerGroup} />
            </div>
          </div>
          <h3 className="font-semibold">Escalation times</h3>
          <div className="grid gap-3 sm:grid-cols-5">
            <div>
              <label className="label">Andon not acknowledged (min)</label>
              <input name="andonAckMinutes" type="number" className="input" defaultValue={s.andonAckMinutes} />
            </div>
            <div>
              <label className="label">Andon not resolved (min)</label>
              <input name="andonResolveMinutes" type="number" className="input" defaultValue={s.andonResolveMinutes} />
            </div>
            <div>
              <label className="label">Machine down, not ack&apos;d (min)</label>
              <input name="machineDownAckMinutes" type="number" className="input" defaultValue={s.machineDownAckMinutes} />
            </div>
            <div>
              <label className="label">Machine issue, not ack&apos;d (h)</label>
              <input name="machineIssueAckHours" type="number" className="input" defaultValue={s.machineIssueAckHours} />
            </div>
            <div>
              <label className="label">Both bins empty (h)</label>
              <input name="bothBinsEmptyHours" type="number" className="input" defaultValue={s.bothBinsEmptyHours} />
            </div>
          </div>
          <button className="btn">Save</button>
        </form>

        <section className="card space-y-3">
          <h2 className="text-xl font-bold">Departments</h2>
          <ul className="divide-y">
            {depts.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-1">
                <span>
                  <b>{d.code}</b> {d.name}
                </span>
                <form action={archiveRecord}>
                  <input type="hidden" name="table" value="department" />
                  <input type="hidden" name="id" value={d.id} />
                  <button className="text-xs text-slate-400 hover:text-hold">archive</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={saveDepartment} className="flex gap-2">
            <input name="code" className="input w-24 uppercase" placeholder="Code" required />
            <input name="name" className="input" placeholder="Name" required />
            <button className="btn-secondary">Add</button>
          </form>
        </section>

        <section className="card space-y-3">
          <h2 className="text-xl font-bold">Work centers (benches, booths, stations)</h2>
          <ul className="divide-y">
            {wcs.map((w) => (
              <li key={w.id} className="flex items-center justify-between py-1">
                <span>
                  <b>{w.code}</b> {w.name} <span className="text-xs text-slate-500">{w.type.toLowerCase()} · {w.department?.name}</span>
                </span>
                <form action={archiveRecord}>
                  <input type="hidden" name="table" value="workCenter" />
                  <input type="hidden" name="id" value={w.id} />
                  <button className="text-xs text-slate-400 hover:text-hold">archive</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={saveWorkCenter} className="grid grid-cols-2 gap-2">
            <input name="code" className="input uppercase" placeholder="Code (B04)" required />
            <input name="name" className="input" placeholder="Name (Bench 4)" required />
            <select name="type" className="input">
              <option value="BENCH">Bench</option>
              <option value="BOOTH">Spray booth</option>
              <option value="MACHINE">Machine</option>
              <option value="STATION">Station</option>
            </select>
            <select name="departmentId" className="input">
              <option value="">Department…</option>
              {depts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input name="finishType" className="input" placeholder="Booth finish (paint / lacquer)" />
            <button className="btn-secondary">Add</button>
          </form>
        </section>

        <section className="card space-y-3">
          <h2 className="text-xl font-bold">Responder groups</h2>
          <p className="text-sm text-slate-600">Add people to groups on their People page.</p>
          <ul className="divide-y">
            {groups.map((g) => (
              <li key={g.id} className="py-1">
                <b>{g.name}</b> <span className="text-xs text-slate-500">{g.code} · {g._count.members} people</span>
              </li>
            ))}
          </ul>
          <form action={addGroup} className="flex gap-2">
            <input name="code" className="input w-32 uppercase" placeholder="Code" required />
            <input name="name" className="input" placeholder="Name" required />
            <button className="btn-secondary">Add</button>
          </form>
        </section>

        <section className="card space-y-3">
          <h2 className="text-xl font-bold">Shop TV displays</h2>
          <p className="text-sm text-slate-600">Open the link on the TV&apos;s browser and leave it full screen. Tap the screen once so it can beep for new andons.</p>
          <ul className="space-y-2">
            {displays.map((d) => (
              <li key={d.id} className="text-sm">
                <b>{d.name}</b>
                <div className="break-all font-mono text-xs">{`${appUrl()}/display/${d.token}`}</div>
                <form action={revokeDisplay}>
                  <input type="hidden" name="id" value={d.id} />
                  <button className="text-xs text-hold underline">revoke</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={addDisplay} className="flex gap-2">
            <input name="name" className="input" placeholder="e.g. Finishing room TV" required />
            <select name="departmentId" className="input w-40">
              <option value="">Whole shop</option>
              {depts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <button className="btn-secondary">Create link</button>
          </form>
        </section>

        <section className="card space-y-3">
          <h2 className="text-xl font-bold">Phone notifications</h2>
          <PushSetup enabled={pushEnabled()} publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} floor={user.mode === "floor"} />
        </section>

        {user.roles.includes("ADMIN") && (
          <form action={addFacility} className="card space-y-3">
            <h2 className="text-xl font-bold">Add facility</h2>
            <div className="flex gap-2">
              <input name="code" className="input w-24 uppercase" placeholder="MBB" required />
              <input name="name" className="input" placeholder="Maine Bunk Beds" required />
            </div>
            <input name="timeZone" className="input" defaultValue="America/New_York" />
            <button className="btn-secondary">Add facility</button>
          </form>
        )}
      </div>
    </Shell>
  );
}
