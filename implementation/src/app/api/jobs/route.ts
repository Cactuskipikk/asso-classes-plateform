import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { forbidden, requireRoles, serverError, unauthorized } from "@/lib/api-utils";
import { JOB_NAMES } from "@/lib/jobs";
import { prisma } from "@/lib/prisma";

/** The last run of each daily task, for the office. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const jobs = await Promise.all(
      JOB_NAMES.map(async (job) => {
        const [last, lastOk] = await Promise.all([
          prisma.jobRun.findFirst({ where: { job }, orderBy: { startedAt: "desc" } }),
          prisma.jobRun.findFirst({ where: { job, status: "OK" }, orderBy: { day: "desc" } }),
        ]);
        return {
          job,
          lastDay: last?.day ?? null,
          status: last?.status ?? null,
          error: last?.status === "ERROR" ? last.error : null,
          lastSuccess: lastOk?.finishedAt ?? null,
        };
      })
    );
    return NextResponse.json(jobs);
  } catch (error) {
    return serverError(error);
  }
}
