INSERT INTO "Category" ("id", "slug", "nameEn", "nameAr", "createdAt", "updatedAt")
VALUES ('zero-cat-pants', 'pants', 'Pants', 'بناطيل', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
