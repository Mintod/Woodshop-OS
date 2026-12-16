import { execSync } from "node:child_process";
import "./env";

/** Create a fresh test database and apply migrations once per run. */
export default function setup() {
  const url = new URL(process.env.DATABASE_URL!);
  const name = url.pathname.slice(1);
  if (!name.endsWith("_test")) throw new Error(`Refusing to reset a non-test database: ${name}`);
  const admin = new URL(url.toString());
  admin.pathname = "/postgres";
  execSync(`psql "${admin}" -c 'DROP DATABASE IF EXISTS "${name}" WITH (FORCE)' -c 'CREATE DATABASE "${name}"'`, { stdio: "ignore" });
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "ignore" });
}
