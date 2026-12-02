-- CreateEnum
CREATE TYPE "AgeGroup" AS ENUM ('TEEN', 'ADULT');

-- CreateTable
CREATE TABLE "UserProfile" (
    "userId" UUID NOT NULL,
    "nickname" VARCHAR(10) NOT NULL,
    "ageGroup" "AgeGroup" NOT NULL,
    "dailyRecordTarget" INTEGER NOT NULL,
    "sleepGoalMinutes" INTEGER NOT NULL,
    "caffeineLimitMg" INTEGER NOT NULL,
    "stretchingPerWeek" INTEGER NOT NULL,
    "meditationPerWeek" INTEGER NOT NULL,
    "stepsGoal" INTEGER NOT NULL,
    "avatar" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserProfile_nickname_key" ON "UserProfile"("nickname");

-- AddForeignKey
ALTER TABLE "UserProfile" ADD CONSTRAINT "UserProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

