/**
 * Runs the daily tasks once, for a server without a scheduler of its own:
 * add it to the crontab, for example every day at 06:00. The web route
 * /api/cron/daily does the same for hosts that call a URL.
 */
import { runDailyJobs } from "@/lib/jobs";
import { prisma } from "@/lib/prisma";

runDailyJobs()
  .then((runs) => {
    for (const run of runs) console.log(run.day, run.job, run.status, run.error ?? "");
    if (runs.some((r) => r.status === "ERROR")) process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
