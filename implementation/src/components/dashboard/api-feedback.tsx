"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/components/ui/use-toast";
import { ApiError, type ApiEvent } from "@/lib/dashboard-helpers";

/** Turns API successes and failures into short, translated messages. */
export function ApiFeedback() {
  const t = useTranslations("errors");
  const tCourses = useTranslations("courses");

  useEffect(() => {
    /** "3 cours, 12 élèves", from the counts the API sends back. */
    const usageList = (body: Record<string, unknown>) =>
      (["courses", "students", "classes", "decisions"] as const)
        .filter((key) => Number(body[key]) > 0)
        .map((key) => t(`usedBy.${key}`, { count: Number(body[key]) }))
        .join(", ");

    function onError(event: Event) {
      const { status, read, code, body } = (event as CustomEvent<ApiEvent>).detail;
      const slot = (code === "room_taken" || code === "teacher_busy") && body;
      const message = slot
        ? t(code === "room_taken" ? "roomTaken" : "teacherBusy", {
            course: String(slot.course || tCourses("collectiveName")),
            teacher: String(slot.teacher),
            room: String(slot.room),
            start: String(slot.startTime),
            end: String(slot.endTime),
          })
        : code === "year_closed"
          ? t("yearClosed")
          : code === "last_admin"
            ? t("lastAdmin")
            : code === "name_taken"
              ? t("nameTaken")
              : code === "in_use" && body
                ? t("inUse", { list: usageList(body) })
          : status === 0
          ? t("offline")
          : status === 403
            ? t("forbidden")
            : status === 409
              ? t("conflict")
              : status === 400 && !read
                ? t("invalid")
                : read
                  ? t("loadFailed")
                  : t("saveFailed");
      toast({
        variant: "destructive",
        title: message,
        action: read ? (
          <ToastAction altText={t("retry")} onClick={() => window.location.reload()}>
            {t("retry")}
          </ToastAction>
        ) : undefined,
      });
    }
    function onSaved() {
      toast({ title: t("saved") });
    }
    // Failures are already shown: they must not also crash the page.
    function onUnhandled(event: PromiseRejectionEvent) {
      if (event.reason instanceof ApiError) event.preventDefault();
    }
    window.addEventListener("api-error", onError);
    window.addEventListener("api-saved", onSaved);
    window.addEventListener("unhandledrejection", onUnhandled);
    return () => {
      window.removeEventListener("api-error", onError);
      window.removeEventListener("api-saved", onSaved);
      window.removeEventListener("unhandledrejection", onUnhandled);
    };
  }, [t, tCourses]);

  return null;
}
