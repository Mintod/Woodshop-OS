import { requireUser } from "@/lib/auth";
import { boardData } from "@/lib/board";
import { Shell, PageTitle } from "@/components/Shell";
import { Board } from "@/components/Board";

/** Screen 5: shop dashboard. */
export default async function Dashboard() {
  const user = await requireUser("dashboard.view");
  const initial = await boardData(user.facilityId);
  return (
    <Shell user={user}>
      <PageTitle sub="Updates every few seconds">Shop dashboard</PageTitle>
      <Board initial={initial} />
    </Shell>
  );
}
