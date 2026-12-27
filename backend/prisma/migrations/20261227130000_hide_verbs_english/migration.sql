-- Hide the Verbs section in English (conjugation adds little there). Data only.
-- To revert: UPDATE "languages" SET "sections" = 'vocabulary,verbs,essays' WHERE "code" = 'en';
UPDATE "languages" SET "sections" = 'vocabulary,essays'
WHERE "code" = 'en' AND "sections" = 'vocabulary,verbs,essays';
