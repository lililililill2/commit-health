-- CreateTable
CREATE TABLE "FoodCalorie" (
    "key" VARCHAR(120) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "kcal" INTEGER NOT NULL,
    "serving" VARCHAR(40) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FoodCalorie_pkey" PRIMARY KEY ("key")
);

