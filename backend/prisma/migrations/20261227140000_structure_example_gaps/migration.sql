-- Additive: cached fill-the-gap exercise per structure example (nullable).
ALTER TABLE "structure_examples" ADD COLUMN "gapText" TEXT;
ALTER TABLE "structure_examples" ADD COLUMN "gapAnswer" TEXT;
ALTER TABLE "structure_examples" ADD COLUMN "gapHint" TEXT;
