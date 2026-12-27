-- English "Verb patterns": 4 more patterns + afford/succeed/consider first in the queue.
INSERT INTO "words" ("id", "term", "definition", "trap", "topicId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, v.term, v.definition, v.trap, t."id", NOW() + (v.ord * INTERVAL '1 millisecond'), NOW()
FROM "topics" t
JOIN "languages" l ON l."id" = t."languageId" AND l."code" = 'en'
CROSS JOIN (VALUES
  ('commit to doing', 'comprometerse a hacer algo', 'commit to do', 0),
  ('put off doing', 'posponer hacer algo', 'put off to do', 1),
  ('fail to do', 'no conseguir hacer algo', 'fail doing', 2),
  ('risk doing', 'arriesgarse a hacer algo', 'risk to do', 3)
) AS v(term, definition, trap, ord)
WHERE t."name" = 'Verb patterns'
  AND NOT EXISTS (SELECT 1 FROM "words" w WHERE w."topicId" = t."id" AND w."term" = v.term);

-- Priority new words are taken oldest-first: move these three to the front.
UPDATE "words" w SET "createdAt" = sub.first - (CASE w."term" WHEN 'afford to do' THEN 3 WHEN 'succeed in doing' THEN 2 ELSE 1 END) * INTERVAL '1 millisecond'
FROM (
  SELECT t."id" AS "topicId", MIN(w2."createdAt") AS first
  FROM "topics" t JOIN "languages" l ON l."id" = t."languageId" AND l."code" = 'en'
  JOIN "words" w2 ON w2."topicId" = t."id"
  WHERE t."name" = 'Verb patterns'
  GROUP BY t."id"
) sub
WHERE w."topicId" = sub."topicId" AND w."term" IN ('afford to do', 'succeed in doing', 'consider doing');

UPDATE "words" w SET "definition" = 'plantearse / pensar en hacer algo'
FROM "topics" t JOIN "languages" l ON l."id" = t."languageId" AND l."code" = 'en'
WHERE w."topicId" = t."id" AND t."name" = 'Verb patterns' AND w."term" = 'think of doing';
