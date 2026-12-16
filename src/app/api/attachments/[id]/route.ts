import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  const { id } = await ctx.params;
  const att = await db.attachment.findUnique({ where: { id } });
  if (!att || att.companyId !== user.companyId) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(att.data), { headers: { "content-type": att.mime, "cache-control": "private, max-age=604800, immutable" } });
}
