-- CreateTable
CREATE TABLE "ShopPurchase" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itemId" VARCHAR(40) NOT NULL,
    "price" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShopPurchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShopPurchase_userId_itemId_key" ON "ShopPurchase"("userId", "itemId");

-- AddForeignKey
ALTER TABLE "ShopPurchase" ADD CONSTRAINT "ShopPurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

