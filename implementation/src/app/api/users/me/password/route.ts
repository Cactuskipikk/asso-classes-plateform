import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkCurrentPassword, setPassword } from "@/lib/password-reset";
import { changePasswordSchema } from "@/lib/validations";
import { badRequest, serverError, unauthorized } from "@/lib/api-utils";

/** Changes one's own password, with the current one (053). Signs out everywhere. */
export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const parsed = changePasswordSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());

    const check = await checkCurrentPassword(session.user.id, parsed.data.currentPassword);
    if (check === "rate_limited") return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    if (check === "wrong_password") return NextResponse.json({ error: "wrong_password" }, { status: 400 });

    await setPassword(session.user.id, parsed.data.password);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
