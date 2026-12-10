ALTER TABLE "Category"
ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;

INSERT INTO "Category" ("id", "slug", "nameEn", "nameAr", "createdAt", "updatedAt")
VALUES (
  'hoodies-category',
  'hoodies',
  'Hoodies',
  'هوديز',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("slug") DO NOTHING;
