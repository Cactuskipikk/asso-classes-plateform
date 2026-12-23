-- AlterTable
ALTER TABLE "CourseSession" ADD COLUMN     "checkInAt" TIMESTAMP(3),
ADD COLUMN     "checkInById" TEXT,
ADD COLUMN     "lateMinutes" INTEGER NOT NULL DEFAULT 0;

-- AddForeignKey
ALTER TABLE "CourseSession" ADD CONSTRAINT "CourseSession_checkInById_fkey" FOREIGN KEY ("checkInById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
