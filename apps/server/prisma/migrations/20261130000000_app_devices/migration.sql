-- CreateTable
CREATE TABLE "AppDevice" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "connectedOn" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AppDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSignInNonce" (
    "nonceHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AppSignInNonce_pkey" PRIMARY KEY ("nonceHash")
);

-- CreateTable
CREATE TABLE "DailyAppMetric" (
    "userId" UUID NOT NULL,
    "recordDate" DATE NOT NULL,
    "steps" INTEGER,
    "distanceMeters" INTEGER,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DailyAppMetric_pkey" PRIMARY KEY ("userId","recordDate")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppDevice_userId_key" ON "AppDevice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AppDevice_tokenHash_key" ON "AppDevice"("tokenHash");

-- CreateIndex
CREATE INDEX "AppSignInNonce_expiresAt_idx" ON "AppSignInNonce"("expiresAt");

-- AddForeignKey
ALTER TABLE "AppDevice" ADD CONSTRAINT "AppDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyAppMetric" ADD CONSTRAINT "DailyAppMetric_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

