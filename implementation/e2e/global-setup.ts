import { execSync } from "node:child_process";
import resetDatabase from "../tests/support/global-setup";
import { getTestDatabaseUrl } from "../tests/support/test-database";

export default async function setup() {
  await resetDatabase();
  execSync("npx tsx prisma/seed.ts", {
    env: { ...process.env, DATABASE_URL: getTestDatabaseUrl() },
    stdio: "pipe",
  });
}
