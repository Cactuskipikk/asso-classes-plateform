import { prisma } from "@/lib/prisma";

export async function resetDatabase() {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const names = tables.map((t) => `"${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE ${names} CASCADE`);
}

let counter = 0;

export function createUser(
  role: "ADMIN" | "TEACHER" | "PARENT" | "STUDENT",
  data: { parentId?: string; classId?: string; teacherType?: string } = {}
) {
  counter += 1;
  return prisma.user.create({
    data: {
      email: `${role.toLowerCase()}${counter}@example.test`,
      password: "stored-password-hash",
      firstName: `${role}${counter}`,
      lastName: "Test",
      phone: "0100000000",
      role,
      ...data,
    },
  });
}

/**
 * Two separate classes, each with a teacher, a parent and a student, plus an
 * administrator and a substitute teacher who has no course.
 * Both courses take place on Saturday from 09:00 to 10:30.
 */
export async function createSchool() {
  const year = await prisma.schoolYear.create({
    data: {
      name: "2026-2027",
      startDate: new Date("2026-09-01"),
      endDate: new Date("2027-06-30"),
      active: true,
    },
  });
  const discipline = await prisma.discipline.create({
    data: { name: "Langue arabe" },
  });

  async function createGroup(name: string) {
    const cls = await prisma.class.create({
      data: {
        name,
        organizationType: "BY_SUBJECT",
        disciplineId: discipline.id,
        schoolYearId: year.id,
      },
    });
    const teacher = await createUser("TEACHER", { teacherType: "TITULAR" });
    const parent = await createUser("PARENT");
    const student = await createUser("STUDENT", {
      parentId: parent.id,
      classId: cls.id,
    });
    const room = await prisma.room.create({ data: { name: `Salle ${name}` } });
    const course = await prisma.courseSchedule.create({
      data: {
        classId: cls.id,
        teacherId: teacher.id,
        roomId: room.id,
        dayOfWeek: 6,
        startTime: "09:00",
        endTime: "10:30",
        schoolYearId: year.id,
      },
    });
    return { cls, teacher, parent, student, room, course };
  }

  return {
    year,
    discipline,
    admin: await createUser("ADMIN"),
    substitute: await createUser("TEACHER", { teacherType: "SUBSTITUTE" }),
    a: await createGroup("A"),
    b: await createGroup("B"),
  };
}

export type School = Awaited<ReturnType<typeof createSchool>>;

export function createSession(courseScheduleId: string, date: string) {
  return prisma.courseSession.create({
    data: { courseScheduleId, date: new Date(date) },
  });
}
