import { prisma } from "@/lib/prisma";
import { notificationEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/transport";

/** After this many failures the email is given up (FAILED), the notification stays in the app. */
export const EMAIL_MAX_ATTEMPTS = 5;
/** A failed email is tried again after this long. */
const RETRY_AFTER_MS = 10 * 60 * 1000;
/** Older than this, an email is no longer worth sending (e.g. tomorrow's course). */
const EXPIRE_AFTER_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * Sends the notification emails waiting (029). Called right after a
 * notification is made, and by the daily task for the retries. Each row is
 * claimed before sending, so two runs at once never send it twice.
 */
export async function deliverPendingEmails(
  options: { ids?: string[]; limit?: number; now?: Date } = {}
) {
  const now = options.now ?? new Date();
  const retryBefore = new Date(now.getTime() - RETRY_AFTER_MS);

  // Too old to be useful: not sent.
  const expired = await prisma.notification.updateMany({
    where: { emailStatus: "PENDING", createdAt: { lt: new Date(now.getTime() - EXPIRE_AFTER_MS) } },
    data: { emailStatus: "SKIPPED", emailError: "expired" },
  });

  const due = await prisma.notification.findMany({
    where: {
      emailStatus: "PENDING",
      ...(options.ids ? { id: { in: options.ids } } : {}),
      OR: [{ emailTriedAt: null }, { emailTriedAt: { lt: retryBefore } }],
    },
    include: { user: { select: { email: true, firstName: true, lastName: true, locale: true, notifyEmail: true } } },
    orderBy: { createdAt: "asc" },
    take: options.limit ?? 200,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const n of due) {
    const claimed = await prisma.notification.updateMany({
      where: {
        id: n.id,
        emailStatus: "PENDING",
        OR: [{ emailTriedAt: null }, { emailTriedAt: { lt: retryBefore } }],
      },
      data: { emailTriedAt: now },
    });
    if (claimed.count === 0) continue;

    // Turned off since, or an erased person: nothing to send.
    if (!n.user.notifyEmail || n.user.email.endsWith(".invalid")) {
      await prisma.notification.update({ where: { id: n.id }, data: { emailStatus: "SKIPPED" } });
      skipped += 1;
      continue;
    }

    const email = await notificationEmail(n, n.user.locale);
    const result = await sendEmail({
      to: n.user.email,
      toName: `${n.user.firstName} ${n.user.lastName}`,
      ...email,
    });
    if (result.ok) {
      await prisma.notification.update({
        where: { id: n.id },
        data: { emailStatus: "SENT", emailSentAt: now, emailError: null, emailAttempts: { increment: 1 } },
      });
      sent += 1;
    } else {
      const attempts = n.emailAttempts + 1;
      await prisma.notification.update({
        where: { id: n.id },
        data: {
          emailAttempts: attempts,
          emailError: result.error,
          emailStatus: attempts >= EMAIL_MAX_ATTEMPTS ? "FAILED" : "PENDING",
        },
      });
      failed += 1;
    }
  }
  return { sent, failed, skipped, expired: expired.count };
}

/** For the settings card: how emails went over the last 7 days. */
export async function emailSummary(now = new Date()) {
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const rows = await prisma.notification.groupBy({
    by: ["emailStatus"],
    where: { emailStatus: { not: null }, createdAt: { gte: since } },
    _count: { _all: true },
  });
  const count = (status: string) => rows.find((r) => r.emailStatus === status)?._count._all ?? 0;
  const lastError = await prisma.notification.findFirst({
    where: { emailError: { not: null }, emailTriedAt: { gte: since }, NOT: { emailError: "expired" } },
    orderBy: { emailTriedAt: "desc" },
    select: { emailError: true, emailTriedAt: true },
  });
  return {
    sent: count("SENT"),
    pending: count("PENDING"),
    failed: count("FAILED"),
    lastError: lastError?.emailError ?? null,
    lastErrorAt: lastError?.emailTriedAt ?? null,
  };
}
