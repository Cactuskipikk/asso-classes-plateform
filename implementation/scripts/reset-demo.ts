/**
 * Resets a demo database: erases everything, applies the migrations, then
 * writes the demo data. Refused unless the seed guard accepts the database
 * (a local one, or a remote one confirmed with DEMO_MODE=true and
 * SEED_DEMO_HOST). See DEPLOYMENT.md, section 6.10.
 */
import { execFileSync } from "node:child_process";
import { assertSeedAllowed } from "./seed-guard";

assertSeedAllowed(process.env);

const host = new URL(process.env.DATABASE_URL ?? "").hostname;
console.log(`Remise à zéro de la base de démonstration sur ${host}…`);

const run = (args: string[]) => execFileSync("npx", args, { stdio: "inherit", env: process.env });
run(["prisma", "migrate", "reset", "--force", "--skip-seed", "--skip-generate"]);
run(["tsx", "prisma/seed.ts"]);

console.log("Base de démonstration prête.");
