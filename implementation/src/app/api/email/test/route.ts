import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { emailConfig, sendEmail } from "@/lib/email/transport";
import { forbidden, serverError, unauthorized } from "@/lib/api-utils";
import { createTranslator } from "next-intl";
import { messagesFor, renderEmail } from "@/lib/email/templates";

/** Sends a test email to the administrator asking, to check it arrives (029). */
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    const me = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { email: true, firstName: true, lastName: true, locale: true },
    });
    const { locale, messages } = await messagesFor(me.locale);
    const t = createTranslator({ locale, messages, namespace: "email" }) as unknown as (key: string) => string;
    const email = await renderEmail({
      locale,
      title: t("testTitle"),
      body: [t("testBody")],
      link: "/dashboard/settings",
      footer: false,
    });
    const result = await sendEmail({ to: me.email, toName: `${me.firstName} ${me.lastName}`, ...email });
    return NextResponse.json(
      { ...result, to: me.email, provider: emailConfig().provider },
      { status: result.ok ? 200 : 502 }
    );
  } catch (error) {
    return serverError(error);
  }
}
