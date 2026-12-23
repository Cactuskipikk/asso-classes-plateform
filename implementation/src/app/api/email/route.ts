import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { emailSummary } from "@/lib/email/deliver";
import { emailConfig } from "@/lib/email/transport";
import { forbidden, serverError, unauthorized } from "@/lib/api-utils";

/** For the office: how emails are sent, and how it went this week (029). */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    const config = emailConfig();
    return NextResponse.json({
      provider: config.provider,
      from: config.from,
      configured: config.configured,
      ...(await emailSummary()),
    });
  } catch (error) {
    return serverError(error);
  }
}
