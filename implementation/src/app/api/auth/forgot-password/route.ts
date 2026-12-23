import { NextRequest, NextResponse } from "next/server";
import { requestPasswordReset } from "@/lib/password-reset";
import { clientAddress } from "@/lib/rate-limit";
import { forgotPasswordSchema } from "@/lib/validations";
import { badRequest, serverError } from "@/lib/api-utils";

/** Asks for a link by email. Always the same answer, account or not (053). */
export async function POST(request: NextRequest) {
  try {
    const parsed = forgotPasswordSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
    await requestPasswordReset(parsed.data.email, parsed.data.locale ?? "", clientAddress(request.headers));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
