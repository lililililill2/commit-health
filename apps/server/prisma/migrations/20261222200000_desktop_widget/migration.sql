-- AlterTable
ALTER TABLE "ConditionRecord" ADD COLUMN     "note" VARCHAR(60);

-- CreateTable
CREATE TABLE "DesktopDevice" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DesktopDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesktopPairingCode" (
    "codeHash" CHAR(64) NOT NULL,
    "userId" UUID NOT NULL,
    "challenge" VARCHAR(64),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DesktopPairingCode_pkey" PRIMARY KEY ("codeHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "DesktopDevice_userId_key" ON "DesktopDevice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "DesktopDevice_tokenHash_key" ON "DesktopDevice"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "DesktopPairingCode_userId_key" ON "DesktopPairingCode"("userId");

-- CreateIndex
CREATE INDEX "DesktopPairingCode_expiresAt_idx" ON "DesktopPairingCode"("expiresAt");

-- AddForeignKey
ALTER TABLE "DesktopDevice" ADD CONSTRAINT "DesktopDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesktopPairingCode" ADD CONSTRAINT "DesktopPairingCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
