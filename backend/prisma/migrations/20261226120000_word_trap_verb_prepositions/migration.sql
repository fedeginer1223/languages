-- Additive: optional "trap" alternative for 2-option multiple choice.
ALTER TABLE "words" ADD COLUMN "trap" TEXT;

-- Seed topic "Verbos + preposición" in every French language (idempotent).
-- To revert: delete the topic (its words cascade) and drop the column.
INSERT INTO "topics" ("id", "name", "description", "languageId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, 'Verbos + preposición', 'Verbos cuya preposición cambia respecto al español', l."id", NOW(), NOW()
FROM "languages" l
WHERE l."code" = 'fr'
  AND NOT EXISTS (SELECT 1 FROM "topics" t WHERE t."languageId" = l."id" AND t."name" = 'Verbos + preposición');

INSERT INTO "words" ("id", "term", "definition", "trap", "topicId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, v.term, v.definition, v.trap, t."id", NOW() + (v.ord * INTERVAL '1 millisecond'), NOW()
FROM "topics" t
JOIN "languages" l ON l."id" = t."languageId" AND l."code" = 'fr'
CROSS JOIN (VALUES
  ('appeler qqn', 'llamar a alguien', 'appeler à qqn', 0),
  ('attendre qqn', 'esperar a alguien', 'attendre à qqn', 1),
  ('aider qqn', 'ayudar a alguien', 'aider à qqn', 2),
  ('connaître qqn', 'conocer a alguien', 'connaître à qqn', 3),
  ('écouter qqn', 'escuchar a alguien', 'écouter à qqn', 4),
  ('regarder qqn', 'mirar a alguien', 'regarder à qqn', 5),
  ('chercher qqn', 'buscar a alguien', 'chercher à qqn', 6),
  ('oublier qqch', 'olvidarse de algo', 'oublier de qqch', 7),
  ('téléphoner à qqn', 'telefonear a alguien', 'téléphoner qqn', 8),
  ('penser à qqch', 'pensar en algo', 'penser en qqch', 9),
  ('faire confiance à qqn', 'confiar en alguien', 'faire confiance en qqn', 10),
  ('avoir besoin de qqch', 'necesitar algo', 'avoir besoin qqch', 11),
  ('profiter de qqch', 'aprovechar algo', 'profiter qqch', 12),
  ('s''approcher de qqch', 'acercarse a algo', 's''approcher à qqch', 13),
  ('rêver de qqch', 'soñar con algo', 'rêver avec qqch', 14),
  ('jouer de qqch', 'tocar un instrumento', 'jouer qqch', 15),
  ('essayer de faire', 'intentar hacer algo', 'essayer faire', 16),
  ('décider de faire', 'decidir hacer algo', 'décider faire', 17),
  ('oublier de faire', 'olvidar hacer algo', 'oublier faire', 18),
  ('réussir à faire', 'conseguir hacer algo', 'réussir faire', 19),
  ('refuser de faire', 'negarse a hacer algo', 'refuser à faire', 20),
  ('venir de faire', 'acabar de hacer algo', 'venir à faire', 21),
  ('demander à qqn de faire', 'pedirle a alguien que haga algo', 'demander qqn de faire', 22),
  ('dire à qqn de faire', 'decirle a alguien que haga algo', 'dire qqn de faire', 23)
) AS v(term, definition, trap, ord)
WHERE t."name" = 'Verbos + preposición'
  AND NOT EXISTS (SELECT 1 FROM "words" w WHERE w."topicId" = t."id" AND w."term" = v.term);
