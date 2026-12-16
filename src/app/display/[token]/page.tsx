import { db } from "@/lib/db";
import { Board } from "@/components/Board";

/** Screen 6: kiosk department board for a shop TV, signed in by display token (VIS-1). */
export default async function Display({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await db.displayToken.findUnique({ where: { token } });
  if (!t || t.revokedAt) return <p className="p-10 text-3xl">This display link is not valid. Ask a manager for a new one (Settings → Displays).</p>;
  return <Board token={token} tv />;
}
