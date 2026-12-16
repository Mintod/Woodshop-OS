import type { Machine } from "@prisma/client";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveMachine } from "./actions";

export async function MachineForm({ user, machine }: { user: SessionUser; machine: Machine | null }) {
  const [depts, wcs, users] = await Promise.all([
    db.department.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" } }),
    db.workCenter.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { companyId: user.companyId, active: true, memberships: { some: { facilityId: user.facilityId } } }, orderBy: { name: "asc" } }),
  ]);
  return (
    <form action={saveMachine} className="card grid max-w-3xl gap-4 sm:grid-cols-2">
      {machine && <input type="hidden" name="id" value={machine.id} />}
      <div>
        <label className="label">Machine code</label>
        <input name="code" className="input uppercase" required defaultValue={machine?.code ?? ""} placeholder="WB01" />
      </div>
      <div>
        <label className="label">Name</label>
        <input name="name" className="input" required defaultValue={machine?.name ?? ""} placeholder="Widebelt sander" />
      </div>
      <div>
        <label className="label">Make</label>
        <input name="make" className="input" defaultValue={machine?.make ?? ""} />
      </div>
      <div>
        <label className="label">Model</label>
        <input name="model" className="input" defaultValue={machine?.model ?? ""} />
      </div>
      <div>
        <label className="label">Serial</label>
        <input name="serial" className="input" defaultValue={machine?.serial ?? ""} />
      </div>
      <div>
        <label className="label">Criticality</label>
        <select name="criticality" className="input" defaultValue={machine?.criticality ?? "B"}>
          <option value="A">A: production stops without it</option>
          <option value="B">B: slows production</option>
          <option value="C">C: has a workaround</option>
        </select>
      </div>
      <div>
        <label className="label">Department</label>
        <select name="departmentId" className="input" defaultValue={machine?.departmentId ?? ""}>
          <option value="">None</option>
          {depts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Work center</label>
        <select name="workCenterId" className="input" defaultValue={machine?.workCenterId ?? ""}>
          <option value="">None</option>
          {wcs.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Responsible maintenance tech</label>
        <select name="responsibleUserId" className="input" defaultValue={machine?.responsibleUserId ?? ""}>
          <option value="">Maintenance group</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-center gap-2 self-end">
        <input type="checkbox" name="qualificationRequired" defaultChecked={machine?.qualificationRequired} /> Operators must be qualified
      </label>
      <div className="sm:col-span-2">
        <label className="label">Common issues (one per line, shown as buttons on Report issue)</label>
        <textarea name="commonIssues" rows={4} className="input py-2" defaultValue={machine?.commonIssues.join("\n") ?? ""} placeholder={"Belt tracking off\nDust collection weak\nStrange noise"} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Notes</label>
        <input name="notes" className="input" defaultValue={machine?.notes ?? ""} />
      </div>
      <div className="sm:col-span-2">
        <button className="btn">{machine ? "Save machine" : "Create machine"}</button>
      </div>
    </form>
  );
}
