-- DropForeignKey
ALTER TABLE "DesktopDevice" DROP CONSTRAINT "DesktopDevice_userId_fkey";

-- DropForeignKey
ALTER TABLE "DesktopPairingCode" DROP CONSTRAINT "DesktopPairingCode_userId_fkey";

-- DropTable
DROP TABLE "DesktopDevice";

-- DropTable
DROP TABLE "DesktopPairingCode";
