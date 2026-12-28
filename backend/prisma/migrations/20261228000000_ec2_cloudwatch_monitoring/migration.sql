ALTER TABLE "Server"
ADD COLUMN "instanceId" VARCHAR(19);

CREATE UNIQUE INDEX "Server_region_instanceId_key"
ON "Server"("region", "instanceId");

ALTER TABLE "Metric"
ALTER COLUMN "cpuUsage" DROP NOT NULL,
ALTER COLUMN "ramUsage" DROP NOT NULL,
ALTER COLUMN "available" DROP NOT NULL,
ALTER COLUMN "available" DROP DEFAULT;

WITH duplicate_samples AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "serverId", "timestamp"
      ORDER BY "id"
    ) AS row_number
  FROM "Metric"
)
DELETE FROM "Metric"
USING duplicate_samples
WHERE "Metric"."id" = duplicate_samples."id"
  AND duplicate_samples.row_number > 1;

DROP INDEX "Metric_serverId_timestamp_idx";

CREATE UNIQUE INDEX "Metric_serverId_timestamp_key"
ON "Metric"("serverId", "timestamp");
