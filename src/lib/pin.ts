import crypto from "node:crypto";

/** Deterministic, keyed hash of a PIN so it can be looked up and kept unique per company. */
export function pinLookup(pin: string) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET ?? "").update(`pin:${pin}`).digest("hex");
}
