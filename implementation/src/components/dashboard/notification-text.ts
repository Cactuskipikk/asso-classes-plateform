import { CENTER_TIME_ZONE } from "@/lib/center-time";
import { NOTIFICATION_TYPES } from "@/lib/notification-types";

type Translate = (key: string, values?: Record<string, string | number>) => string;

export type NotificationRow = {
  type: string;
  params: Record<string, string | number> | null;
  title: string;
  message: string;
};

const KNOWN = new Set<string>(NOTIFICATION_TYPES);

/** Title and text in the reader's language. Older rows keep their own text. */
export function notificationText(n: NotificationRow, t: Translate, locale: string) {
  if (!n.params || !KNOWN.has(n.type)) return { title: n.title, message: n.message };
  const values = { ...n.params };
  if (typeof values.date === "string") {
    values.date = new Date(`${values.date}T12:00:00Z`).toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: CENTER_TIME_ZONE,
    });
  }
  if (n.type === "REGISTRATION_REJECTED" && !values.reason) values.reason = "-";
  // A collective course has no class.
  if (values.className === "") values.className = t("collectiveCourse");
  if (n.type === "COURSE_CANCELLED" && values.reason) {
    values.reason = ` ${t("reasonPrefix")} ${values.reason}`;
  }
  if (n.type === "COURSE_REMINDER") {
    values.homework = values.homework ? ` ${t("homeworkPrefix")} ${values.homework}` : "";
  }
  return {
    title: t(`types.${n.type}.title`, values),
    message: t(`types.${n.type}.message`, values),
  };
}
