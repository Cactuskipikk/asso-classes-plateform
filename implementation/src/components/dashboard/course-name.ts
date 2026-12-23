import { useTranslations } from "next-intl";
import { getDisciplineColor } from "@/lib/dashboard-helpers";

/** What a course is called on screen: its class, or "Collective course". */
export function useCourseName() {
  const t = useTranslations("courses");
  return (course: { class: { name: string } | null }) =>
    course.class?.name ?? t("collectiveName");
}

/** Colour of a course in the planning: its discipline's, or the collective one. */
export function courseColor(course: { class: { discipline: { name: string } } | null }) {
  return course.class ? getDisciplineColor(course.class.discipline.name) : "#0f766e";
}
