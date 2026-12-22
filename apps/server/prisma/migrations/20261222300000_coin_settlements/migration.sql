-- CreateTable
CREATE TABLE "CoinSettlement" (
    "userId" UUID NOT NULL,
    "settledThrough" DATE NOT NULL,
    "coins" INTEGER NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CoinSettlement_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "CoinSettlement" ADD CONSTRAINT "CoinSettlement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

