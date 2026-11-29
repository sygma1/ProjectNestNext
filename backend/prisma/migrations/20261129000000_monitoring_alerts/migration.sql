CREATE TYPE "AlertMetric" AS ENUM ('CPU', 'RAM');

ALTER TABLE "Metric"
ADD COLUMN "available" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "Alert"
ADD COLUMN "metric" "AlertMetric" NOT NULL DEFAULT 'CPU',
ADD COLUMN "enabled" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Incident"
ADD COLUMN "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "resolvedAt" TIMESTAMP(3),
ADD COLUMN "severity" "AlertSeverity" NOT NULL DEFAULT 'Info',
ADD COLUMN "activeKey" TEXT;

UPDATE "Incident" AS incident
SET "severity" = alert."severity"
FROM "Alert" AS alert
WHERE incident."alertId" = alert."id";

UPDATE "Incident" SET "activeKey" = "alertId"::TEXT
WHERE "resolvedAt" IS NULL;

CREATE UNIQUE INDEX "Incident_activeKey_key" ON "Incident"("activeKey");
CREATE INDEX "Metric_serverId_timestamp_idx" ON "Metric"("serverId", "timestamp");
CREATE INDEX "Alert_serverId_enabled_idx" ON "Alert"("serverId", "enabled");
CREATE INDEX "Incident_alertId_triggeredAt_idx" ON "Incident"("alertId", "triggeredAt");
CREATE INDEX "Incident_resolvedAt_triggeredAt_idx" ON "Incident"("resolvedAt", "triggeredAt");
