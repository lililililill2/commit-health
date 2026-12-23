-- CreateTable
CREATE TABLE "RoomDesign" (
    "userId" UUID NOT NULL,
    "slot" VARCHAR(20) NOT NULL,
    "itemId" VARCHAR(40) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RoomDesign_pkey" PRIMARY KEY ("userId","slot")
);

-- AddForeignKey
ALTER TABLE "RoomDesign" ADD CONSTRAINT "RoomDesign_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
