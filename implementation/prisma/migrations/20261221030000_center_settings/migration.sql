-- CreateTable
CREATE TABLE "CenterSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "lateToleranceMinutes" INTEGER NOT NULL DEFAULT 10,

    CONSTRAINT "CenterSettings_pkey" PRIMARY KEY ("id")
);
