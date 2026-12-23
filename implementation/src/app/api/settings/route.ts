import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  badRequest,
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { getCenterSettings, saveCenterSettings } from "@/lib/center-settings";
import { centerSettingsSchema } from "@/lib/validations";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN", "TEACHER"])) {
      return forbidden();
    }

    return NextResponse.json(await getCenterSettings());
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const parsed = centerSettingsSchema.safeParse(await request.json());
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    return NextResponse.json(await saveCenterSettings(parsed.data));
  } catch (error) {
    return serverError(error);
  }
}
