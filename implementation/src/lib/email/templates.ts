import { createTranslator } from "next-intl";
import { notificationText } from "@/components/dashboard/notification-text";
import { intlLocale } from "@/components/dashboard/use-dates";
import { DEFAULT_LOCALE, LOCALES } from "@/i18n/locales";

type Messages = Record<string, unknown>;
const cache = new Map<string, Messages>();

export async function messagesFor(locale: string): Promise<{ locale: string; messages: Messages }> {
  const known = (LOCALES as readonly string[]).includes(locale) ? locale : DEFAULT_LOCALE;
  if (!cache.has(known)) {
    cache.set(known, (await import(`../../../messages/${known}.json`)).default as Messages);
  }
  return { locale: known, messages: cache.get(known)! };
}

/**
 * Types whose text is practical (a course, a substitute, a registration):
 * the email shows it. For the others the email gives the title only and
 * sends to the app for the detail (029: few personal data in emails).
 */
export const DETAILED = new Set([
  "COURSE_CANCELLED",
  "COURSE_REMINDER",
  "SUBSTITUTE_ASSIGNED",
  "SUBSTITUTE_REMOVED",
  "SUBSTITUTION_IN_CLASS",
  "REGISTRATION_APPROVED",
  "REENROLLMENT_OPEN",
  "COURSE_GOAL_REACHED",
]);

export function appUrl() {
  return (process.env.NEXTAUTH_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A plain email in the reader's language, right to left for Arabic and Sorani. */
export async function renderEmail(input: {
  locale: string;
  title: string;
  /** Paragraphs of the body; none = "open the app for the detail". */
  body?: string[];
  /** Screen of the app to open, e.g. /dashboard/payments. */
  link?: string | null;
  /** The button's words, "Open the app" by default. */
  action?: string;
  footer?: boolean;
}) {
  const { locale, messages } = await messagesFor(input.locale);
  const t = createTranslator({ locale, messages, namespace: "email" }) as unknown as (key: string) => string;
  const appName = (messages.common as { appName: string }).appName;
  const rtl = locale === "ar" || locale === "ku";
  const url = `${appUrl()}/${locale}${input.link ?? "/dashboard/notifications"}`;
  const body = input.body?.length ? input.body : [t("seeApp")];
  const footer = input.footer === false ? null : t("footer");

  const html = `<!DOCTYPE html>
<html lang="${locale === "ku" ? "ckb" : locale}" dir="${rtl ? "rtl" : "ltr"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(input.title)}</title></head>
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px">
<tr><td style="padding:24px;text-align:${rtl ? "right" : "left"}">
<p style="margin:0 0 16px;font-size:13px;color:#6b7280">${escape(appName)}</p>
<h1 style="margin:0 0 16px;font-size:20px">${escape(input.title)}</h1>
${body.map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${escape(p)}</p>`).join("\n")}
<p style="margin:24px 0"><a href="${escape(url)}" style="display:inline-block;padding:10px 18px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:6px">${escape(input.action ?? t("open"))}</a></p>
${footer ? `<p style="margin:0;font-size:12px;color:#6b7280">${escape(footer)}</p>` : ""}
</td></tr></table>
</body></html>`;

  const text = [appName, "", input.title, "", ...body.flatMap((p) => [p, ""]), `${input.action ?? t("open")} : ${url}`, ...(footer ? ["", footer] : [])].join("\n");
  return { subject: `${input.title} – ${appName}`, html, text };
}

/** A notification's title and message in the reader's language. */
export async function translatedNotification(
  n: { type: string; params: unknown; title: string; message: string },
  userLocale: string
) {
  const { locale, messages } = await messagesFor(userLocale);
  const t = createTranslator({ locale, messages, namespace: "notifications" }) as unknown as (
    key: string,
    values?: Record<string, string | number>
  ) => string;
  const text = notificationText(
    { type: n.type, params: (n.params as Record<string, string | number> | null) ?? null, title: n.title, message: n.message },
    t,
    intlLocale(locale)
  );
  return { locale, messages, text };
}

/** The email of a notification, in its recipient's language. */
export async function notificationEmail(
  n: { type: string; params: unknown; link: string | null; title: string; message: string },
  userLocale: string
) {
  const { locale, text } = await translatedNotification(n, userLocale);
  return renderEmail({
    locale,
    title: text.title,
    body: DETAILED.has(n.type) ? [text.message] : undefined,
    link: n.link,
  });
}
