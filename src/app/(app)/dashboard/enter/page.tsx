import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDay, outputDays, shopToday } from "@/lib/output";
import { facilitySettings } from "@/lib/settings";
import { Shell, PageTitle } from "@/components/Shell";
import { DayForm, TargetForm } from "./Forms";

const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

/** End-of-day entry for a lead or manager, plus the targets for whoever runs settings. */
export default async function EnterDay({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser("output.enter");
  const sp = await searchParams;
  const f = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  const today = shopToday(f.timeZone);
  const date = isDay(sp.date) && sp.date <= today ? sp.date : today;
  const [day] = await outputDays(db, user.facilityId, date, 1);
  const t = facilitySettings(f.settings).outputTargets;
  return (
    <Shell user={user}>
      <PageTitle
        sub={user.facilityName}
        actions={
          <Link href="/dashboard" className="btn-secondary">
            Back to dashboard
          </Link>
        }
      >
        Enter the day&apos;s numbers
      </PageTitle>
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <DayForm
          key={`${user.facilityId}-${date}`}
          date={date}
          today={today}
          exists={!!day}
          initial={{ pieces: str(day?.pieces), people: str(day?.people), hours: str(day?.hours), dollars: str(day?.dollars), note: day?.note ?? "" }}
        />
        {user.perms.has("settings.edit") && <TargetForm key={user.facilityId} initial={{ pieces: str(t.pieces), dollarsPerHour: str(t.dollarsPerHour), minutesPerPiece: str(t.minutesPerPiece) }} />}
      </div>
    </Shell>
  );
}
