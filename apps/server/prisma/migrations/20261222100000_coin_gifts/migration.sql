-- CreateTable
CREATE TABLE "CoinGift" (
    "id" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "receiverId" UUID NOT NULL,
    "recordDate" DATE NOT NULL,
    "message" VARCHAR(40) NOT NULL,
    "coins" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMPTZ(3),

    CONSTRAINT "CoinGift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoinGift_senderId_recordDate_idx" ON "CoinGift"("senderId", "recordDate");

-- CreateIndex
CREATE INDEX "CoinGift_receiverId_claimedAt_idx" ON "CoinGift"("receiverId", "claimedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CoinGift_senderId_receiverId_recordDate_key" ON "CoinGift"("senderId", "receiverId", "recordDate");

-- AddForeignKey
ALTER TABLE "CoinGift" ADD CONSTRAINT "CoinGift_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoinGift" ADD CONSTRAINT "CoinGift_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

