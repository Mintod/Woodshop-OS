import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, cookieMaxAge, signSession, verifySession } from "@/lib/session";

const PUBLIC = [/^\/login/, /^\/api\/auth\//, /^\/display\//, /^\/api\/board/, /^\/api\/cron\//, /^\/forbidden/, /^\/offline/];

/** Sign-in gate + sliding idle timeout (floor tablets sign out after 30 idle minutes). */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();
  const claims = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!claims) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, message: "Not signed in" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  // Background polling must not keep an idle tablet signed in
  if (!req.headers.get("x-sos-poll")) {
    res.cookies.set(SESSION_COOKIE, await signSession(claims), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: cookieMaxAge(claims.mode),
    });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest).*)"],
};
