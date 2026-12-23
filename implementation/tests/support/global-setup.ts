import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { getTestDatabaseUrl } from "./test-database";

export default async function setup() {
  const url = getTestDatabaseUrl();
  const prisma = new PrismaClient({ datasourceUrl: url });
  await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS "public" CASCADE');
  await prisma.$disconnect();
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
