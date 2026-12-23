import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { badRequest, serverError, unauthorized } from "@/lib/api-utils";

const endpoint = z.string().url().max(2000).startsWith("https://");
const deviceSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  label: z.string().trim().max(50).optional(),
});

/**
 * This browser receives the reader's notifications. A browser has one
 * subscription: on a shared phone it follows whoever turned it on last.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const parsed = deviceSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());

    const { keys, label } = parsed.data;
    const data = { userId: session.user.id, p256dh: keys.p256dh, auth: keys.auth, label: label || null, failures: 0 };
    const device = await prisma.pushDevice.upsert({
      where: { endpoint: parsed.data.endpoint },
      update: data,
      create: { ...data, endpoint: parsed.data.endpoint },
      select: { id: true, label: true, createdAt: true },
    });
    return NextResponse.json(device, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}

/** This browser no longer receives anything. */
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const parsed = z.object({ endpoint }).safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());

    const { count } = await prisma.pushDevice.deleteMany({
      where: { endpoint: parsed.data.endpoint, userId: session.user.id },
    });
    return NextResponse.json({ removed: count });
  } catch (error) {
    return serverError(error);
  }
}
