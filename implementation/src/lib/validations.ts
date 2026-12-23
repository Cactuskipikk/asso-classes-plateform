import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[0-9]/, "Password must contain at least one digit")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character");

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Invalid time format (HH:mm)");

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

/** Date of the published policy, to be changed whenever its text changes. */
export const PRIVACY_POLICY_VERSION = "2026-12-22";

const newEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Invalid email address");

export const registerParentSchema = z.object({
  email: newEmailSchema,
  password: passwordSchema,
  firstName: z.string().min(1, "First name is required").max(100),
  lastName: z.string().min(1, "Last name is required").max(100),
  phone: z.string().min(1, "Phone number is required").max(30),
  gdprConsent: z.literal(true, {
    errorMap: () => ({ message: "GDPR consent is required" }),
  }),
});

export const registerChildSchema = z.object({
  email: newEmailSchema,
  password: passwordSchema,
  firstName: z.string().min(1, "First name is required").max(100),
  lastName: z.string().min(1, "Last name is required").max(100),
  gender: z.enum(["M", "F"], {
    errorMap: () => ({ message: "Gender must be M or F" }),
  }),
  birthDate: z.coerce.date({
    errorMap: () => ({ message: "Invalid birth date" }),
  }),
});

export const registerFamilySchema = z.object({
  parent: registerParentSchema,
  children: z.array(registerChildSchema).min(1).max(10),
});

export const reviewRegistrationSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("APPROVE"),
    children: z.array(z.object({ id: z.string(), classId: z.string().min(1) })),
  }),
  z.object({
    decision: z.literal("REJECT"),
    reason: z.string().trim().min(1).max(1000),
  }),
]);

export const classSchema = z
  .object({
    name: z.string().min(1, "Class name is required").max(200),
    organizationType: z.enum(["BY_SUBJECT", "BY_AGE"], {
      errorMap: () => ({
        message: "Organization type must be BY_SUBJECT or BY_AGE",
      }),
    }),
    ageMin: z.number().int().min(0).max(100).optional(),
    ageMax: z.number().int().min(0).max(100).optional(),
    disciplineId: z.string().min(1, "Discipline is required"),
  })
  .refine(
    (data) => {
      if (data.organizationType === "BY_AGE") {
        return (
          data.ageMin !== undefined &&
          data.ageMax !== undefined &&
          data.ageMin <= data.ageMax
        );
      }
      return true;
    },
    {
      message:
        "ageMin and ageMax are required for BY_AGE classes, and ageMin must be less than or equal to ageMax",
      path: ["ageMin"],
    }
  );

/** A collective course is for all students: it has no class. */
export const courseScheduleSchema = z
  .object({
    classId: z.string().nullish(),
    teacherId: z.string().min(1, "Teacher is required"),
    roomId: z.string().min(1, "Room is required"),
    dayOfWeek: z
      .number()
      .int()
      .min(0, "Day of week must be between 0 and 6")
      .max(6, "Day of week must be between 0 and 6"),
    startTime: timeSchema,
    endTime: timeSchema,
    isCollective: z.boolean(),
  })
  .refine((data) => data.startTime < data.endTime, {
    message: "Start time must be before end time",
    path: ["endTime"],
  })
  .refine((data) => data.isCollective || !!data.classId, {
    message: "Class is required",
    path: ["classId"],
  })
  .transform((data) => ({
    ...data,
    classId: data.isCollective ? null : (data.classId as string),
  }));

/** Teachers only note whether each student came. */
export const attendanceSchema = z.object({
  studentId: z.string().min(1, "Student is required"),
  status: z.enum(["PRESENT", "ABSENT"], {
    errorMap: () => ({ message: "Status must be PRESENT or ABSENT" }),
  }),
});

export const checkInCorrectionSchema = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
});

/**
 * A payment. Its rate is the student's (022) unless given; the free rate is
 * always 0 €, the others need an amount: see `paymentValues` in payments.ts.
 */
export const paymentSchema = z.object({
  studentId: z.string().min(1, "Student is required"),
  amount: z.number().min(0).max(100000).optional(),
  type: z
    .enum(["NORMAL", "REDUCED", "FREE"], {
      errorMap: () => ({
        message: "Payment type must be NORMAL, REDUCED, or FREE",
      }),
    })
    .optional(),
  date: z.coerce.date({
    errorMap: () => ({ message: "Invalid payment date" }),
  }),
  notes: z.string().max(1000).optional(),
});

export const progressItemSchema = z.object({
  studentId: z.string().min(1, "Student is required"),
  title: z.string().min(1, "Title is required").max(500),
  level: z.enum(["ACQUIRED", "IN_PROGRESS", "LEARNING"], {
    errorMap: () => ({
      message: "Level must be ACQUIRED, IN_PROGRESS, or LEARNING",
    }),
  }),
  order: z.number().int().min(0, "Order must be zero or greater"),
});

/** A general appraisal of a student (020). */
export const appraisalSchema = z.object({
  level: z.enum(["ACQUIRED", "IN_PROGRESS", "LEARNING"]),
  comment: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((comment) => comment || null),
});

export const boardMeetingSchema = z.object({
  date: z.coerce.date({
    errorMap: () => ({ message: "Invalid meeting date" }),
  }),
  notes: z.string().max(5000).optional(),
});

const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a date (YYYY-MM-DD)");

/** A board member (036): a name, an office and a mandate. */
export const boardMemberSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    position: z.string().trim().max(100).nullable().optional(),
    startDate: calendarDay,
    endDate: calendarDay.nullable().optional(),
    userId: z.string().min(1).nullable().optional(),
  })
  .refine((member) => !member.endDate || member.endDate >= member.startDate, {
    message: "end_before_start",
    path: ["endDate"],
  });

export const boardDecisionSchema = z.object({
  description: z
    .string()
    .min(1, "Description is required")
    .max(5000, "Description is too long"),
});

export const roomSchema = z.object({
  name: z.string().trim().min(1, "Room name is required").max(200),
  capacity: z.number().int().positive("Capacity must be greater than zero").nullable().optional(),
});

/** A change to a room; `active: true` brings a deactivated room back. */
export const updateRoomSchema = roomSchema.partial().extend({ active: z.literal(true).optional() });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterParentInput = z.infer<typeof registerParentSchema>;
export type RegisterChildInput = z.infer<typeof registerChildSchema>;
export type ClassInput = z.infer<typeof classSchema>;
export type CourseScheduleInput = z.infer<typeof courseScheduleSchema>;
export type AttendanceInput = z.infer<typeof attendanceSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
export type ProgressItemInput = z.infer<typeof progressItemSchema>;
export type BoardMeetingInput = z.infer<typeof boardMeetingSchema>;
export type BoardDecisionInput = z.infer<typeof boardDecisionSchema>;
export type RoomInput = z.infer<typeof roomSchema>;

export const teacherSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: passwordSchema,
  firstName: z.string().min(1, "First name is required").max(100),
  lastName: z.string().min(1, "Last name is required").max(100),
  phone: z.string().max(30).optional(),
  teacherType: z.enum(["TITULAR", "SUBSTITUTE"], {
    errorMap: () => ({
      message: "Teacher type must be TITULAR or SUBSTITUTE",
    }),
  }),
});

export const updateTeacherSchema = z.object({
  email: z.string().email("Invalid email address").optional(),
  password: passwordSchema.optional(),
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().max(30).nullable().optional(),
  teacherType: z.enum(["TITULAR", "SUBSTITUTE"]).optional(),
  active: z.boolean().optional(),
});

export const createStudentSchema = registerChildSchema.extend({
  classId: z.string().optional(),
  parentId: z.string().optional(),
});

export const updateStudentSchema = z.object({
  email: z.string().email("Invalid email address").optional(),
  password: passwordSchema.optional(),
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  classId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  gender: z.enum(["M", "F"]).optional(),
  birthDate: z.coerce.date().optional(),
  active: z.boolean().optional(),
});

/**
 * What a parent may change on their child's account. Class, link to the
 * family and registration status stay with the office: sending them is refused.
 */
export const childProfileSchema = z
  .object({
    email: z.string().email("Invalid email address").optional(),
    password: passwordSchema.optional(),
    firstName: z.string().min(1).max(100).optional(),
    lastName: z.string().min(1).max(100).optional(),
    gender: z.enum(["M", "F"]).optional(),
    birthDate: z.coerce.date().optional(),
  })
  .strict();

export const createClassSchema = z
  .object({
    name: z.string().min(1, "Class name is required").max(200),
    organizationType: z.enum(["BY_SUBJECT", "BY_AGE"], {
      errorMap: () => ({
        message: "Organization type must be BY_SUBJECT or BY_AGE",
      }),
    }),
    ageMin: z.number().int().min(0).max(100).optional(),
    ageMax: z.number().int().min(0).max(100).optional(),
    disciplineId: z.string().min(1, "Discipline is required"),
    schoolYearId: z.string().min(1, "School year is required"),
  })
  .refine(
    (data) => {
      if (data.organizationType === "BY_AGE") {
        return (
          data.ageMin !== undefined &&
          data.ageMax !== undefined &&
          data.ageMin <= data.ageMax
        );
      }
      return true;
    },
    {
      message:
        "ageMin and ageMax are required for BY_AGE classes, and ageMin must be less than or equal to ageMax",
      path: ["ageMin"],
    }
  );

/**
 * A correction to a class. Its year cannot change, and a class is only
 * deactivated through DELETE, which checks that nothing uses it any more.
 */
export const updateClassSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    organizationType: z.enum(["BY_SUBJECT", "BY_AGE"]),
    ageMin: z.number().int().min(0).max(100).nullable().optional(),
    ageMax: z.number().int().min(0).max(100).nullable().optional(),
    disciplineId: z.string().min(1),
  })
  .refine(
    (data) =>
      data.organizationType !== "BY_AGE" ||
      (data.ageMin != null && data.ageMax != null && data.ageMin <= data.ageMax),
    { message: "Age range is required for BY_AGE classes", path: ["ageMin"] }
  )
  .transform((data) =>
    data.organizationType === "BY_AGE" ? data : { ...data, ageMin: null, ageMax: null }
  );

export const disciplineSchema = z.object({
  name: z.string().trim().min(1, "Discipline name is required").max(200),
});

export const schoolYearSchema = z
  .object({
    name: z.string().min(1, "Name is required").max(50),
    startDate: z.coerce.date({
      errorMap: () => ({ message: "Invalid start date" }),
    }),
    endDate: z.coerce.date({
      errorMap: () => ({ message: "Invalid end date" }),
    }),
    active: z.boolean().optional(),
  })
  .refine((data) => data.startDate < data.endDate, {
    message: "Start date must be before end date",
    path: ["endDate"],
  });

// Which year is active changes only by closing it (see closeSchoolYearSchema).
export const updateSchoolYearSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
});

export const closeSchoolYearSchema = z.object({
  nextYearId: z.string().min(1),
  copyPlanning: z.boolean(),
  keepStudents: z.boolean(),
});

export const courseSessionCreateSchema = z.object({
  date: z.coerce.date({
    errorMap: () => ({ message: "Invalid session date" }),
  }),
});

export const updateCourseSessionSchema = z.object({
  status: z
    .enum(["SCHEDULED", "COMPLETED", "CANCELLED"], {
      errorMap: () => ({
        message: "Status must be SCHEDULED, COMPLETED, or CANCELLED",
      }),
    })
    .optional(),
  cancelReason: z.string().max(1000).nullable().optional(),
  content: z.string().max(5000).nullable().optional(),
  homework: z.string().max(5000).nullable().optional(),
});

export const substitutionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  substituteId: z.string().min(1).nullable(),
});

export const recordAttendanceBatchSchema = z.object({
  courseSessionId: z.string().min(1, "Course session is required"),
  attendances: z.array(attendanceSchema).min(1, "At least one attendance is required"),
});

/** The 3-month review: applied, not applied with a reason, or undone (null). */
export const reviewBoardDecisionSchema = z.discriminatedUnion("applied", [
  z.object({ applied: z.literal(true) }),
  z.object({
    applied: z.literal(false),
    notAppliedReason: z.string().trim().min(1, "A reason is required").max(5000),
  }),
  z.object({ applied: z.literal(null) }),
]);

export const updateProgressItemSchema = z.object({
  level: z
    .enum(["ACQUIRED", "IN_PROGRESS", "LEARNING"], {
      errorMap: () => ({
        message: "Level must be ACQUIRED, IN_PROGRESS, or LEARNING",
      }),
    })
    .optional(),
  order: z.number().int().min(0).optional(),
  validatedAt: z.coerce.date().nullable().optional(),
});

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const closureSchema = z
  .object({ name: z.string().trim().min(1).max(100), startDay: dayKey, endDay: dayKey })
  .refine((c) => c.startDay <= c.endDay, {
    message: "The closure must end after it starts",
    path: ["endDay"],
  });

export const centerSettingsSchema = z.object({
  lateToleranceMinutes: z.number().int().min(0).max(60),
});

export const markNotificationsReadSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "At least one notification id is required"),
});

export const updateBoardMeetingSchema = z.object({
  notes: z.string().max(5000).nullable().optional(),
  date: z.coerce.date().optional(),
});

export type TeacherInput = z.infer<typeof teacherSchema>;
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;
export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
export type CreateClassInput = z.infer<typeof createClassSchema>;
export type DisciplineInput = z.infer<typeof disciplineSchema>;
export type SchoolYearInput = z.infer<typeof schoolYearSchema>;

const euros = z.number().positive().max(100000).multipleOf(0.01);

/** A year's fee settings (022): rhythm, normal amount per period, months due. */
export const yearFeesSchema = z.object({
  feeRhythm: z.enum(["MONTHLY", "QUARTERLY", "YEARLY"]),
  feeAmount: euros.nullable(),
  feeMonths: z
    .array(z.number().int().min(1).max(12))
    .min(1)
    .max(12)
    .transform((months) => Array.from(new Set(months))),
});

/** A student's rate for a year: the office decides who is reduced, and how much (Q4). */
export const studentFeeSchema = z
  .object({
    schoolYearId: z.string().min(1).optional(),
    tariff: z.enum(["NORMAL", "REDUCED", "FREE"]),
    reducedAmount: euros.nullable().optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
  })
  .refine((data) => data.tariff !== "REDUCED" || data.reducedAmount, {
    message: "A reduced rate needs its amount",
    path: ["reducedAmount"],
  });

/** "Forgotten password" (053). */
export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(200),
  locale: z.string().max(5).optional(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  password: passwordSchema,
});

export const childPasswordSchema = z.object({ password: passwordSchema });
