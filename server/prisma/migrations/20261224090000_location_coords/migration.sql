-- CM-068: optional site coordinates on the job location list
ALTER TABLE "Location" ADD COLUMN "latitude" REAL;
ALTER TABLE "Location" ADD COLUMN "longitude" REAL;
