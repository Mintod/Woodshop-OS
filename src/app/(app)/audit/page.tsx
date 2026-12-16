import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell, PageTitle } from "@/components/Shell";

/** DAT-3: read-only audit trail of every create, change and archive. */
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ table?: string; page?: string }> }) {
  const user = await requireUser("audit.view");
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const rows = await db.auditLog.findMany({
    where: { companyId: user.companyId, ...(sp.table ? { tableName: sp.table } : {}) },
    orderBy: { at: "desc" },
    skip: page * 100,
    take: 100,
  });
  const names = new Map((await db.user.findMany({ where: { id: { in: rows.map((r) => r.userId).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  const tables = await db.auditLog.findMany({ where: { companyId: user.companyId }, distinct: ["tableName"], select: { tableName: true } });
  const changed = (b: unknown, a: unknown) => {
    if (!a || typeof a !== "object") return "";
    const before = (b ?? {}) as Record<string, unknown>;
    return Object.entries(a as Record<string, unknown>)
      .filter(([k, v]) => !["updatedAt", "createdAt", "id", "companyId", "facilityId"].includes(k) && JSON.stringify(before[k]) !== JSON.stringify(v))
      .slice(0, 6)
      .map(([k, v]) => `${k}: ${b ? `${JSON.stringify(before[k])} → ` : ""}${JSON.stringify(v)}`)
      .join("; ");
  };
  return (
    <Shell user={user}>
      <PageTitle sub="Who changed what, and when. Nobody can edit or delete these entries.">Audit log</PageTitle>
      <form className="mb-3 flex gap-2">
        <select name="table" defaultValue={sp.table ?? ""} className="input w-56">
          <option value="">All records</option>
          {tables.map((t) => (
            <option key={t.tableName}>{t.tableName}</option>
          ))}
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="overflow-x-auto rounded-xl bg-white">
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>Record</th>
              <th>Action</th>
              <th>Changes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{r.at.toLocaleString()}</td>
                <td>{r.userId ? names.get(r.userId) ?? "?" : "system"}</td>
                <td>{r.tableName}</td>
                <td>{r.action}</td>
                <td className="max-w-xl break-words text-xs">{changed(r.before, r.after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex gap-2">
        {page > 0 && (
          <a className="btn-secondary" href={`?table=${sp.table ?? ""}&page=${page - 1}`}>
            Newer
          </a>
        )}
        {rows.length === 100 && (
          <a className="btn-secondary" href={`?table=${sp.table ?? ""}&page=${page + 1}`}>
            Older
          </a>
        )}
      </div>
    </Shell>
  );
}
