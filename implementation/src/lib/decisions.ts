import { Prisma } from "@prisma/client";
import { centerDateKey, centerDateTime } from "@/lib/center-time";

/** Not yet reviewed, and due by the end of the day at the centre. */
export function dueDecisionsWhere(day = centerDateKey(new Date())) {
  return {
    applied: null,
    reviewDate: { lte: centerDateTime(day, "23:59") },
  } satisfies Prisma.BoardDecisionWhereInput;
}
