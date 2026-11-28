CREATE TYPE "ApplicationStatus" AS ENUM ('Active', 'Stopped', 'Deploying', 'Error');

ALTER TABLE "User"
ADD COLUMN "displayName" TEXT;

ALTER TABLE "Application"
ADD COLUMN "environment" TEXT NOT NULL DEFAULT 'production',
ADD COLUMN "status" "ApplicationStatus" NOT NULL DEFAULT 'Active';
