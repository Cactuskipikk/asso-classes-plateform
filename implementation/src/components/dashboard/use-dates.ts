import { useLocale } from "next-intl";
import { CENTER_TIME_ZONE } from "@/lib/center-time";

/**
 * The language to format with. Our "ku" is Sorani, written in Arabic script:
 * for the browser, "ku" is Kurmanji, in Latin script, so Sorani is "ckb".
 */
export function intlLocale(locale: string) {
  return locale === "ku" ? "ckb" : locale;
}

type DateInput = string | Date;

/** Dates in the reader's language, as days at the centre. */
export function useDates() {
  const locale = intlLocale(useLocale());
  const show = (date: DateInput, options: Intl.DateTimeFormatOptions) =>
    new Date(date).toLocaleDateString(locale, { timeZone: CENTER_TIME_ZONE, ...options });
  return {
    /** "12 sept. 2026" */
    day: (date: DateInput) => show(date, { day: "numeric", month: "short", year: "numeric" }),
    /** "12 septembre 2026" */
    long: (date: DateInput) => show(date, { day: "numeric", month: "long", year: "numeric" }),
    /** "12/09" */
    short: (date: DateInput) => show(date, { day: "2-digit", month: "2-digit" }),
    /** "septembre" for 9 */
    monthName: (month: number) =>
      new Date(Date.UTC(2026, month - 1, 15)).toLocaleDateString(locale, {
        timeZone: "UTC",
        month: "long",
      }),
    /** "sept. 2026" for "2026-09" */
    month: (month: string) =>
      new Date(`${month}-15T12:00:00Z`).toLocaleDateString(locale, {
        timeZone: "UTC",
        month: "short",
        year: "numeric",
      }),
  };
}
