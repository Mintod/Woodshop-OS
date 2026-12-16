import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { WASTES } from "@/lib/constants";
import { Shell, PageTitle } from "@/components/Shell";
import { Empty, Photo, Pill, ago } from "@/components/ui";
import { setKaizenStatus } from "./actions";

const STATUSES = ["SUBMITTED", "REVIEWING", "APPROVED", "IMPLEMENTING", "COMPLETED", "NOT_NOW"];
const CLS: Record<string, string> = { SUBMITTED: "bg-slate-100", REVIEWING: "bg-blue-100 text-blue-800", APPROVED: "bg-blue-200 text-blue-900", IMPLEMENTING: "bg-amber-100 text-amber-900", COMPLETED: "bg-green-100 text-green-800", NOT_NOW: "bg-slate-200 text-slate-600" };

/** Simple Phase 1 kaizen list. The full board, PDCA and wins board are Phase 3. */
export default async function KaizenPage() {
  const user = await requireUser("kaizen.submit");
  const review = user.perms.has("kaizen.review");
  const ideas = await db.kaizen.findMany({
    where: { facilityId: user.facilityId, ...(review ? {} : { submittedById: user.id }) },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const names = new Map((await db.user.findMany({ where: { id: { in: ideas.map((i) => i.submittedById).filter(Boolean) as string[] } } })).map((u) => [u.id, u.name]));
  return (
    <Shell user={user}>
      <PageTitle
        sub={review ? "Answer each idea within 7 days" : "Your ideas and where they stand"}
        actions={
          <Link href="/kaizen/new" className="btn bg-ready">
            💡 New idea
          </Link>
        }
      >
        Improvement ideas
      </PageTitle>
      {ideas.length === 0 && <Empty>No ideas yet.</Empty>}
      <div className="grid gap-3">
        {ideas.map((k) => {
          const overdue = k.status === "SUBMITTED" && Date.now() - k.createdAt.getTime() > 7 * 86400000;
          return (
            <div key={k.id} id={k.id} className={`card ${overdue ? "border-2 border-hold" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Pill cls={CLS[k.status]}>{k.status.replace("_", " ").toLowerCase()}</Pill>
                {k.wasteType && <Pill cls="bg-slate-100">{WASTES.find((w) => w.key === k.wasteType)?.label ?? k.wasteType}</Pill>}
                <span className="text-sm text-slate-500">
                  {k.area ? `${k.area} · ` : ""}
                  {k.submittedById ? names.get(k.submittedById) : ""} · {ago(k.createdAt)}
                </span>
                {overdue && <b className="text-sm text-hold">Needs a response</b>}
              </div>
              <p className="mt-2 text-lg font-semibold">{k.problem}</p>
              {k.idea && <p className="text-slate-700">💡 {k.idea}</p>}
              {k.statusReason && <p className="text-sm text-slate-600">Note: {k.statusReason}</p>}
              <Photo id={k.photoId} className="mt-2 h-32 rounded-lg" />
              {review && (
                <form action={setKaizenStatus} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={k.id} />
                  <select name="status" defaultValue={k.status} className="input w-44">
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace("_", " ").toLowerCase()}
                      </option>
                    ))}
                  </select>
                  <input name="reason" className="input w-72" placeholder="Note for the submitter (required for Not now)" />
                  <button className="btn-secondary">Update</button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </Shell>
  );
}
