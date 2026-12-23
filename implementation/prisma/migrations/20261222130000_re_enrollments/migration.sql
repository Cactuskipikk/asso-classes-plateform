-- CreateTable
CREATE TABLE "ReEnrollment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "answeredAt" TIMESTAMP(3),
    "answeredById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReEnrollment_schoolYearId_status_idx" ON "ReEnrollment"("schoolYearId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ReEnrollment_studentId_schoolYearId_key" ON "ReEnrollment"("studentId", "schoolYearId");

-- AddForeignKey
ALTER TABLE "ReEnrollment" ADD CONSTRAINT "ReEnrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReEnrollment" ADD CONSTRAINT "ReEnrollment_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReEnrollment" ADD CONSTRAINT "ReEnrollment_answeredById_fkey" FOREIGN KEY ("answeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

