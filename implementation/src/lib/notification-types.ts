/**
 * Each type has a translated title and message, in messages/*.json
 * (notifications.types). Kept apart from notify.ts so the screens can use it.
 */
export const NOTIFICATION_TYPES = [
  "ABSENCE_ALERT",
  "COURSE_CANCELLED",
  "COURSE_REMINDER",
  "SUBSTITUTE_ASSIGNED",
  "SUBSTITUTE_REMOVED",
  "SUBSTITUTION_IN_CLASS",
  "REGISTRATION_SUBMITTED",
  "REGISTRATION_APPROVED",
  "REGISTRATION_REJECTED",
  "DECISION_CREATED",
  "DECISION_REVIEW_DUE",
  "REENROLLMENT_OPEN",
  "REENROLLMENT_APPROVED",
  "COURSE_GOAL_REACHED",
  "ERASURE_REQUESTED",
  "ERASURE_DUE_SOON",
  "ERASURE_OVERDUE",
  "ERASURE_DONE",
  "ARCHIVE_PURGE_SOON",
  "ARCHIVE_PURGED",
  "UNPAID_FEES",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
