import webpush from "web-push";
import { db } from "./db";

let configured = false;
function configure() {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:admin@example.com", pub, priv);
  configured = true;
  return true;
}

export function pushEnabled() {
  return !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;
}

/**
 * Send web push for notifications written inside a DB transaction (NTF-1).
 * Called after each floor action commits and by the cron endpoint as a safety net.
 */
export async function deliverPendingPush(limit = 200) {
  const pending = await db.notification.findMany({
    where: { pushPending: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  if (!pending.length) return 0;
  await db.notification.updateMany({ where: { id: { in: pending.map((p) => p.id) } }, data: { pushPending: false } });
  if (!configure()) return 0;
  let sent = 0;
  for (const n of pending) {
    const subs = await db.pushSubscription.findMany({ where: { userId: n.userId } });
    for (const s of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: n.title, body: n.body ?? "", url: n.url ?? "/tasks", urgent: n.urgent }),
          { urgency: n.urgent ? "high" : "normal", TTL: 3600 },
        );
        sent++;
      } catch (err: unknown) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        else console.error("push failed", code);
      }
    }
  }
  return sent;
}
