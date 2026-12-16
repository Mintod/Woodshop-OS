import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { db } from "./db";
import { enterActor } from "./context";
import { permissionsFor, type Permission } from "./permissions";
import { SESSION_COOKIE, cookieMaxAge, signSession, verifySession, type SessionClaims } from "./session";

export type SessionUser = {
  id: string;
  name: string;
  email: string | null;
  companyId: string;
  facilityId: string;
  facilityName: string;
  facilities: { id: string; name: string; code: string }[];
  roles: Role[];
  perms: Set<Permission>;
  mode: "floor" | "office";
  deviceId?: string;
};

export class ForbiddenError extends Error {
  status = 403;
}

export { pinLookup } from "./pin";

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export async function startSession(claims: SessionClaims) {
  const token = await signSession(claims);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: cookieMaxAge(claims.mode),
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function loadSessionUser(claims: SessionClaims): Promise<SessionUser | null> {
  const user = await db.user.findUnique({
    where: { id: claims.uid },
    include: { memberships: { include: { facility: true } }, roles: true },
  });
  if (!user || !user.active || user.companyId !== claims.cid) return null;
  const facilities = user.memberships
    .filter((m) => !m.facility.archivedAt)
    .map((m) => ({ id: m.facility.id, name: m.facility.name, code: m.facility.code }));
  const isCompanyWide = user.roles.some((r) => r.facilityId === null && (r.role === "ADMIN" || r.role === "EXECUTIVE"));
  let allFacilities = facilities;
  if (isCompanyWide) {
    const all = await db.facility.findMany({ where: { companyId: user.companyId, archivedAt: null }, orderBy: { name: "asc" } });
    allFacilities = all.map((f) => ({ id: f.id, name: f.name, code: f.code }));
  }
  const current = allFacilities.find((f) => f.id === claims.fid) ?? allFacilities[0];
  if (!current) return null;
  const roles = user.roles.filter((r) => r.facilityId === null || r.facilityId === current.id).map((r) => r.role);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    companyId: user.companyId,
    facilityId: current.id,
    facilityName: current.name,
    facilities: allFacilities,
    roles: Array.from(new Set(roles)),
    perms: permissionsFor(roles),
    mode: claims.mode,
    deviceId: claims.did,
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const claims = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const user = await loadSessionUser(claims);
  if (user) enterActor({ userId: user.id, companyId: user.companyId, deviceId: user.deviceId });
  return user;
}

/** For pages: redirect to sign-in when signed out; 403 page when the permission is missing. */
export async function requireUser(perm?: Permission): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (perm && !user.perms.has(perm)) redirect(`/forbidden?need=${perm}`);
  return user;
}

/** For API routes and server actions: throw instead of redirecting. */
export async function requireApiUser(perm?: Permission): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ForbiddenError("Not signed in");
  if (perm && !user.perms.has(perm)) throw new ForbiddenError(`Missing permission: ${perm}`);
  return user;
}

export function can(user: SessionUser | null, perm: Permission) {
  return !!user && user.perms.has(perm);
}

// ---- simple in-memory PIN attempt limiter (per device / IP) ----
const attempts = new Map<string, { count: number; until: number }>();
export function pinRateLimited(key: string): boolean {
  const a = attempts.get(key);
  return !!a && a.count >= 5 && a.until > Date.now();
}
export function recordPinAttempt(key: string, ok: boolean) {
  if (ok) {
    attempts.delete(key);
    return;
  }
  const a = attempts.get(key) ?? { count: 0, until: 0 };
  a.count += 1;
  a.until = Date.now() + 60_000;
  attempts.set(key, a);
}
