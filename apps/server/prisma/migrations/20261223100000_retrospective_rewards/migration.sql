-- CreateTable
CREATE TABLE "RetrospectiveReward" (
    "userId" UUID NOT NULL,
    "recordDate" DATE NOT NULL,
    "coins" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetrospectiveReward_pkey" PRIMARY KEY ("userId","recordDate")
);

-- AddForeignKey
ALTER TABLE "RetrospectiveReward" ADD CONSTRAINT "RetrospectiveReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

