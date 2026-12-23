import { Prisma } from "@prisma/client";
import { courseStudentsWhere } from "@/lib/access";
import { adminsWhere } from "@/lib/admin-rights";
import { deliverPendingEmails } from "@/lib/email/deliver";
import { prisma } from "@/lib/prisma";
import { pushNotifications } from "@/lib/push/deliver";
import { centerDateKey } from "@/lib/center-time";
import type { NotificationType } from "@/lib/notification-types";

export type { NotificationType };

type Params = Record<string, string | number>;

export type NotificationInput = {
  type: NotificationType;
  /** Shown in the text. A `date` is a day at the centre, as "yyyy-MM-dd". */
  params?: Params;
  link?: string;
  /** Identifies the event: sending it twice creates nothing more. */
  key: string;
};

/**
 * The single way to notify people. It never throws: a notification that
 * fails must not undo the action that caused it.
 */
export async function notify(
  recipientIds: Iterable<string>,
  input: NotificationInput
) {
  try {
    const ids = Array.from(new Set(recipientIds));
    if (ids.length === 0) return 0;
    const users = await prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, notifyEmail: true, notifyPush: true },
    });
    const { count } = await prisma.notification.createMany({
      data: users.map((user) => ({
        userId: user.id,
        type: input.type,
        params: (input.params ?? {}) as Prisma.InputJsonObject,
        link: input.link,
        dedupeKey: input.key,
        emailStatus: user.notifyEmail ? "PENDING" : null,
        pushStatus: user.notifyPush ? "PENDING" : null,
      })),
      skipDuplicates: true,
    });
    await sendEmailsOf(ids, input.key);
    await sendPushesOf(ids, input.key);
    return count;
  } catch (error) {
    console.error("Notification failed", input.type, error);
    return 0;
  }
}

/**
 * The emails of these new notifications leave at once (029); a few earlier
 * ones that failed are tried again on the way. Never throws.
 */
async function sendEmailsOf(userIds: string[], key: string) {
  try {
    const waiting = await prisma.notification.findMany({
      where: { userId: { in: userIds }, dedupeKey: key, emailStatus: "PENDING" },
      select: { id: true },
    });
    if (waiting.length > 0) await deliverPendingEmails({ ids: waiting.map((n) => n.id) });
    await deliverPendingEmails({ limit: 10 });
  } catch (error) {
    console.error("Email delivery failed", key, error);
  }
}

/** The push notifications of these new notifications (030). Never throws. */
async function sendPushesOf(userIds: string[], key: string) {
  try {
    const waiting = await prisma.notification.findMany({
      where: { userId: { in: userIds }, dedupeKey: key, pushStatus: "PENDING" },
      select: { id: true },
    });
    if (waiting.length > 0) await pushNotifications(waiting.map((n) => n.id));
  } catch (error) {
    console.error("Push delivery failed", key, error);
  }
}

export function dayParam(date: Date) {
  return centerDateKey(date);
}

export async function activeAdminIds(except?: string) {
  const admins = await prisma.user.findMany({
    where: { ...adminsWhere, ...(except ? { id: { not: except } } : {}) },
    select: { id: true },
  });
  return admins.map((a) => a.id);
}

/** Active students of the class and their parents. */
/** The students a course is for, and their parents. */
export async function familiesOfCourse(course: {
  classId: string | null;
  isCollective: boolean;
  schoolYearId: string;
}) {
  const students = await prisma.user.findMany({
    where: courseStudentsWhere(course),
    select: { id: true, parentId: true },
  });
  return students.flatMap((s) => (s.parentId ? [s.id, s.parentId] : [s.id]));
}
