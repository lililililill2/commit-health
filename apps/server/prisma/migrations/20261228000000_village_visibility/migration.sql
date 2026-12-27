-- Whether people who are not friends yet can meet the user in the village.
ALTER TABLE "UserProfile" ADD COLUMN "showInVillage" BOOLEAN NOT NULL DEFAULT true;
