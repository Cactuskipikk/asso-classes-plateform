import { createTranslator } from "next-intl";
import { DETAILED, translatedNotification } from "@/lib/email/templates";
import { prisma } from "@/lib/prisma";
import { sendPush, type PushPayload } from "@/lib/push/transport";

/** A device is removed after this many failures in a row. */
export const PUSH_MAX_FAILURES = 5;

/**
 * What the lock screen shows (030): the text of a practical notification
 * (a course, a substitute...), otherwise only that there is something to
 * read in the app. Absences, payments or erasures never show there.
 */
async function payloadOf(
  n: { id: string; type: string; params: unknown; link: string | null; title: string; message: string },
  userLocale: string
): Promise<PushPayload> {
  const { locale, messages, text } = await translatedNotification(n, userLocale);
  const t = createTranslator({ locale, messages, namespace: "push" }) as unknown as (key: string) => string;
  const url = `/${locale}${n.link ?? "/dashboard/notifications"}`;
  return DETAILED.has(n.type)
    ? { title: text.title, body: text.message, url, tag: n.id }
    : { title: t("title"), body: t("body"), url, tag: n.id };
}

/**
 * Sends these new notifications to every device of their readers, once:
 * a push that fails is not tried again, the notification stays in the app
 * and the email. Never throws.
 */
export async function pushNotifications(ids: string[]) {
  const waiting = await prisma.notification.findMany({
    where: { id: { in: ids }, pushStatus: "PENDING" },
    include: { user: { select: { locale: true, notifyPush: true, pushDevices: true } } },
  });
  for (const n of waiting) {
    try {
      const devices = n.user.notifyPush ? n.user.pushDevices : [];
      if (devices.length === 0) {
        await prisma.notification.update({ where: { id: n.id }, data: { pushStatus: "SKIPPED" } });
        continue;
      }
      const payload = await payloadOf(n, n.user.locale);
      let delivered = 0;
      for (const device of devices) {
        const result = await sendPush(device, payload);
        if (result.ok) {
          delivered += 1;
          await prisma.pushDevice.update({
            where: { id: device.id },
            data: { failures: 0, lastSentAt: new Date() },
          });
        } else if (result.gone || device.failures + 1 >= PUSH_MAX_FAILURES) {
          await prisma.pushDevice.deleteMany({ where: { id: device.id } });
        } else {
          await prisma.pushDevice.update({ where: { id: device.id }, data: { failures: { increment: 1 } } });
        }
      }
      await prisma.notification.update({
        where: { id: n.id },
        data: { pushStatus: delivered > 0 ? "SENT" : "FAILED" },
      });
    } catch (error) {
      console.error("Push failed", n.id, error);
    }
  }
}
