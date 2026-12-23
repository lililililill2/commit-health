-- CreateTable
CREATE TABLE "Retrospective" (
    "userId" UUID NOT NULL,
    "period" VARCHAR(10) NOT NULL,
    "endDate" DATE NOT NULL,
    "lines" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Retrospective_pkey" PRIMARY KEY ("userId","period","endDate")
);

-- AddForeignKey
ALTER TABLE "Retrospective" ADD CONSTRAINT "Retrospective_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

