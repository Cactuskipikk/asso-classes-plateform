import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pushConfig } from "@/lib/push/transport";
import { serverError, unauthorized } from "@/lib/api-utils";

/** The key a browser needs to subscribe, and the reader's devices (030). */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const devices = await prisma.pushDevice.findMany({
      where: { userId: session.user.id },
      select: { id: true, endpoint: true, label: true, createdAt: true, lastSentAt: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ publicKey: pushConfig()?.publicKey ?? null, devices });
  } catch (error) {
    return serverError(error);
  }
}
