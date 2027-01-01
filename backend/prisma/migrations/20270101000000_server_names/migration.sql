ALTER TABLE "Server" ADD COLUMN "name" TEXT;

WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY provider, region, id) AS row_number
  FROM "Server"
)
UPDATE "Server" AS server
SET name = 'Server ' || numbered.row_number
FROM numbered
WHERE server.id = numbered.id;

ALTER TABLE "Server" ALTER COLUMN "name" SET NOT NULL;
