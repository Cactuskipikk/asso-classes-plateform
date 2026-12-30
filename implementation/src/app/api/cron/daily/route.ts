import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { runDailyJobs } from "@/lib/jobs";
import { serverError } from "@/lib/api-utils";

// Always run: never served from a cache.
export const dynamic = "force-dynamic";
// Leaves the tasks a minute on platforms that stop functions early (Vercel).
export const maxDuration = 60;

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Compares the whole secret in constant time. */
function hasSecret(request: Request, secret: string) {
  const given = request.headers.get("authorization") ?? "";
  return timingSafeEqual(digest(given), digest(`Bearer ${secret}`));
}

/**
 * Called once a day by the host's scheduler, with the header
 * "Authorization: Bearer <CRON_SECRET>". GET suits Vercel Cron, POST the
 * other schedulers. Answers 500 when a task failed, so that the scheduler
 * reports it; the other tasks have run anyway.
 */
async function run(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) {
    return NextResponse.json({ error: "cron_disabled" }, { status: 503 });
  }
  if (!hasSecret(request, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const runs = await runDailyJobs();
    const ok = runs.every((r) => r.status !== "ERROR");
    return NextResponse.json({ ok, runs }, { status: ok ? 200 : 500 });
  } catch (error) {
    return serverError(error);
  }
}

export const GET = run;
export const POST = run;
