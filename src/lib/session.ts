import { SignJWT, jwtVerify } from "jose";

/** Edge-safe session token helpers (used by middleware and server code). */
export const SESSION_COOKIE = "sos_session";
export const FLOOR_IDLE_SECONDS = 30 * 60; // shared tablets sign out after 30 min idle (screen 1)
export const OFFICE_IDLE_SECONDS = 12 * 60 * 60;

export type SessionClaims = {
  uid: string;
  cid: string;
  fid: string;
  mode: "floor" | "office";
  did?: string;
};

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) throw new Error("SESSION_SECRET must be set (16+ chars)");
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims) {
  const ttl = claims.mode === "floor" ? FLOOR_IDLE_SECONDS : OFFICE_IDLE_SECONDS;
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttl)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload as unknown as SessionClaims;
  } catch {
    return null;
  }
}

export function cookieMaxAge(mode: SessionClaims["mode"]) {
  return mode === "floor" ? FLOOR_IDLE_SECONDS : OFFICE_IDLE_SECONDS;
}
