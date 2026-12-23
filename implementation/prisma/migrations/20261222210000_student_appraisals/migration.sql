-- CreateTable
CREATE TABLE "StudentAppraisal" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "comment" TEXT,
    "authorId" TEXT,
    "schoolYearId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentAppraisal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentAppraisal_studentId_createdAt_idx" ON "StudentAppraisal"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "StudentAppraisal_schoolYearId_idx" ON "StudentAppraisal"("schoolYearId");

-- AddForeignKey
ALTER TABLE "StudentAppraisal" ADD CONSTRAINT "StudentAppraisal_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAppraisal" ADD CONSTRAINT "StudentAppraisal_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAppraisal" ADD CONSTRAINT "StudentAppraisal_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

