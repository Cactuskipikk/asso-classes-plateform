-- AlterTable
ALTER TABLE "SchoolYear" ADD COLUMN "closedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "StudentYear" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,

    CONSTRAINT "StudentYear_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentYear_schoolYearId_idx" ON "StudentYear"("schoolYearId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentYear_studentId_schoolYearId_key" ON "StudentYear"("studentId", "schoolYearId");

-- AddForeignKey
ALTER TABLE "StudentYear" ADD CONSTRAINT "StudentYear_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentYear" ADD CONSTRAINT "StudentYear_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentYear" ADD CONSTRAINT "StudentYear_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
