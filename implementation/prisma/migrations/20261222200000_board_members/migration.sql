-- DropForeignKey
ALTER TABLE "BoardAttendance" DROP CONSTRAINT "BoardAttendance_memberId_fkey";

-- CreateTable
CREATE TABLE "BoardMember" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "position" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BoardMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BoardMember_userId_idx" ON "BoardMember"("userId");

-- Those already marked at a meeting become members, under the same id,
-- linked to their account, in office since their first meeting (036).
INSERT INTO "BoardMember" ("id", "firstName", "lastName", "startDate", "userId", "updatedAt")
SELECT u."id", u."firstName", u."lastName", MIN(m."date")::date, u."id", CURRENT_TIMESTAMP
FROM "BoardAttendance" a
JOIN "User" u ON u."id" = a."memberId"
JOIN "BoardMeeting" m ON m."id" = a."boardMeetingId"
GROUP BY u."id", u."firstName", u."lastName";

-- AddForeignKey
ALTER TABLE "BoardMember" ADD CONSTRAINT "BoardMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardAttendance" ADD CONSTRAINT "BoardAttendance_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "BoardMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

