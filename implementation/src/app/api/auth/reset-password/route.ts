import { NextRequest, NextResponse } from "next/server";
import { resetPassword } from "@/lib/password-reset";
import { resetPasswordSchema } from "@/lib/validations";
import { badRequest, serverError } from "@/lib/api-utils";

/** Sets a new password with the link received by email (053). */
export async function POST(request: NextRequest) {
  try {
    const parsed = resetPasswordSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
    const result = await resetPassword(parsed.data.token, parsed.data.password);
    if (!result.ok) return NextResponse.json({ error: result.failure }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
