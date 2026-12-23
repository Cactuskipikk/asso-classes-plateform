import type { Prisma } from "@prisma/client";

/** What is shown of an appraisal (020): the author by name only. */
export const appraisalSelect = {
  id: true,
  level: true,
  comment: true,
  createdAt: true,
  author: { select: { firstName: true, lastName: true } },
} satisfies Prisma.StudentAppraisalSelect;
