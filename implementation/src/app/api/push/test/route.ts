import { NextResponse } from "next/server";
import { createTranslator } from "next-intl";
import { auth } from "@/lib/auth";
import { messagesFor } from "@/lib/email/templates";
import { prisma } from "@/lib/prisma";
import { PUSH_MAX_FAILURES } from "@/lib/push/deliver";
import { sendPush } from "@/lib/push/transport";
import { serverError, unauthorized } from "@/lib/api-utils";

/** A test notification to each of the reader's devices. */
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { locale: true, pushDevices: true },
    });
    const { locale, messages } = await messagesFor(user.locale);
    const t = createTranslator({ locale, messages, namespace: "push" }) as unknown as (key: string) => string;
    const payload = { title: t("testTitle"), body: t("testBody"), url: `/${locale}/dashboard/settings`, tag: "test" };

    let sent = 0;
    for (const device of user.pushDevices) {
      const result = await sendPush(device, payload);
      if (result.ok) sent += 1;
      else if (result.gone || device.failures + 1 >= PUSH_MAX_FAILURES) {
        await prisma.pushDevice.deleteMany({ where: { id: device.id } });
      }
    }
    return NextResponse.json({ sent, devices: user.pushDevices.length });
  } catch (error) {
    return serverError(error);
  }
}
