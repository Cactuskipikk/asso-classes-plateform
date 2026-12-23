/**
 * Creates the missing sessions of every active course, until the end of the
 * school year. Safe to run again: run it once after deploying issue 017.
 */
import { prisma } from "@/lib/prisma";
import { planAllSessions } from "@/lib/session-plan";

planAllSessions()
  .then((count) => console.log(`${count} session(s) created.`))
  .finally(() => prisma.$disconnect());
