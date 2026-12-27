-- Seed topic "Verb patterns" in every English language (idempotent). Uses the optional
-- "trap" column (2-option multiple choice). To revert: delete the topic.
INSERT INTO "topics" ("id", "name", "description", "languageId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, 'Verb patterns', 'Verbo + to / -ing / preposición / objeto', l."id", NOW(), NOW()
FROM "languages" l
WHERE l."code" = 'en'
  AND NOT EXISTS (SELECT 1 FROM "topics" t WHERE t."languageId" = l."id" AND t."name" = 'Verb patterns');

INSERT INTO "words" ("id", "term", "definition", "trap", "topicId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, v.term, v.definition, v.trap, t."id", NOW() + (v.ord * INTERVAL '1 millisecond'), NOW()
FROM "topics" t
JOIN "languages" l ON l."id" = t."languageId" AND l."code" = 'en'
CROSS JOIN (VALUES
  ('decide to do', 'decidir hacer algo', 'decide doing', 0),
  ('manage to do', 'conseguir hacer algo', 'manage doing', 1),
  ('agree to do', 'aceptar hacer algo', 'agree doing', 2),
  ('refuse to do', 'negarse a hacer algo', 'refuse doing', 3),
  ('aim to do', 'tener como objetivo hacer algo', 'aim doing', 4),
  ('afford to do', 'poder permitirse hacer algo', 'afford doing', 5),
  ('consider doing', 'considerar hacer algo', 'consider to do', 6),
  ('avoid doing', 'evitar hacer algo', 'avoid to do', 7),
  ('suggest doing', 'sugerir hacer algo', 'suggest to do', 8),
  ('recommend doing', 'recomendar hacer algo', 'recommend to do', 9),
  ('keep doing', 'seguir haciendo algo', 'keep to do', 10),
  ('not mind doing', 'no importarle a uno hacer algo', 'not mind to do', 11),
  ('enjoy doing', 'disfrutar haciendo algo', 'enjoy to do', 12),
  ('finish doing', 'terminar de hacer algo', 'finish to do', 13),
  ('think of doing', 'pensar en hacer algo', 'think in doing', 14),
  ('insist on doing', 'insistir en hacer algo', 'insist in doing', 15),
  ('succeed in doing', 'tener éxito en hacer algo', 'succeed to do', 16),
  ('apologise for doing', 'disculparse por hacer algo', 'apologise for do', 17),
  ('encourage sb to do', 'animar a alguien a hacer algo', 'encourage sb doing', 18),
  ('enable sb to do', 'posibilitar que alguien haga algo', 'enable sb do', 19),
  ('persuade sb to do', 'convencer a alguien de hacer algo', 'persuade sb of doing', 20),
  ('want sb to do', 'querer que alguien haga algo', 'want that sb does', 21),
  ('ask sb to do', 'pedirle a alguien que haga algo', 'ask sb that they do', 22),
  ('make sb do', 'hacer que alguien haga algo', 'make sb to do', 23),
  ('let sb do', 'dejar que alguien haga algo', 'let sb to do', 24),
  ('stop doing', 'dejar de hacer algo', 'stop to do', 25),
  ('stop to do', 'pararse a hacer algo', 'stop doing', 26),
  ('remember to do', 'acordarse de hacer algo (no olvidarlo)', 'remember doing', 27),
  ('remember doing', 'recordar haber hecho algo', 'remember to do', 28),
  ('forget to do', 'olvidarse de hacer algo', 'forget doing', 29),
  ('try to do', 'intentar hacer algo (esforzarse)', 'try doing', 30),
  ('try doing', 'probar a hacer algo (a ver qué pasa)', 'try to do', 31),
  ('regret doing', 'arrepentirse de haber hecho algo', 'regret to do', 32),
  ('look forward to doing', 'tener ganas de hacer algo', 'look forward to do', 33),
  ('be used to doing', 'estar acostumbrado a hacer algo', 'be used to do', 34),
  ('be worth doing', 'merecer la pena hacer algo', 'be worth to do', 35),
  ('used to do', 'solía hacer algo', 'used to doing', 36),
  ('would rather do', 'preferir hacer algo', 'would rather to do', 37)
) AS v(term, definition, trap, ord)
WHERE t."name" = 'Verb patterns'
  AND NOT EXISTS (SELECT 1 FROM "words" w WHERE w."topicId" = t."id" AND w."term" = v.term);
