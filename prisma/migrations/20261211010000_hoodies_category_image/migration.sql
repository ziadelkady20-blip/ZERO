ALTER TABLE "Category"
ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;

-- Reuse the existing Hoodie category if present, preserving its id and all product relations.
UPDATE "Category"
SET "slug" = 'hoodies',
    "nameEn" = 'Hoodies',
    "nameAr" = 'هوديز'
WHERE "slug" = '47637388'
  AND NOT EXISTS (
    SELECT 1 FROM "Category" AS existing
    WHERE existing."slug" = 'hoodies'
  );

-- Create the category only when this database does not already contain it.
INSERT INTO "Category" ("id", "slug", "nameEn", "nameAr", "createdAt", "updatedAt")
SELECT 'hoodies-category', 'hoodies', 'Hoodies', 'هوديز', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (
  SELECT 1 FROM "Category" WHERE "slug" = 'hoodies'
)
ON CONFLICT DO NOTHING;
