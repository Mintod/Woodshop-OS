import fs from "node:fs";

/** Point the app at the test database before anything imports Prisma. */
function loadDotEnv() {
  if (!fs.existsSync(".env")) return;
  for (const line of fs.readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
loadDotEnv();
export function testDbUrl() {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const u = new URL(process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/shopos");
  if (!u.pathname.endsWith("_test")) u.pathname = `${u.pathname.replace(/\/$/, "")}_test`;
  return u.toString();
}
process.env.DATABASE_URL = testDbUrl();
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-secret-test-secret";
