-- CreateTable
CREATE TABLE "Closure" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDay" TEXT NOT NULL,
    "endDay" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Closure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Closure_endDay_idx" ON "Closure"("endDay");

-- CreateIndex
CREATE UNIQUE INDEX "CourseSession_courseScheduleId_date_key" ON "CourseSession"("courseScheduleId", "date");
