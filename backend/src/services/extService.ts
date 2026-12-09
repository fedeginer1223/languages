import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { wordService, normalizeTerm } from './wordService';
import { structureService } from './structureService';

export const DEFAULT_TOPIC = 'Vocabulario General';

export class ExtError extends Error {
  constructor(public code: 'language_not_found' | 'q_required', message: string, public status: number) {
    super(message);
  }
}

// ---- Shared zod schemas (REST body validation + MCP tool inputs) ----
const text200 = z.string().trim().min(1).max(200);

export const languageField = z.string().trim().min(1).describe('Código del idioma, p. ej. "fr" (ver get_languages)');

export const wordsShape = {
  language: languageField,
  topic: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe('Nombre del tema. Si se omite, las palabras van a "Vocabulario General"'),
  words: z
    .array(
      z.object({
        term: text200.describe('Término en el idioma; sustantivos con artículo indefinido (une tartiflette), verbos en infinitivo'),
        definition: text200.describe('Definición breve en español'),
      })
    )
    .min(1)
    .max(200),
};
export const wordsBody = z.object(wordsShape);
export type WordsInput = z.infer<typeof wordsBody>;

export const structuresShape = {
  language: languageField,
  structures: z
    .array(
      z.object({
        pattern: text200.describe('Frase modelo / estructura'),
        category: z.string().trim().min(1).max(100).optional().describe('Categoría (por defecto "general")'),
        examples: z
          .array(z.object({ text: text200, spanish: text200.optional() }))
          .max(30)
          .optional()
          .describe('Ejemplos con su traducción al español'),
      })
    )
    .min(1)
    .max(100),
};
export const structuresBody = z.object(structuresShape);
export type StructuresInput = z.infer<typeof structuresBody>;

export const searchShape = {
  language: languageField,
  q: z.string().describe('Texto a buscar en términos y definiciones'),
};
export const topicsShape = { language: languageField };

// ---- Business logic ----
async function requireLanguage(userId: string, code: string) {
  const lang = code
    ? await prisma.language.findFirst({
        where: { userId, code: { equals: code.trim(), mode: 'insensitive' } },
      })
    : null;
  if (!lang) throw new ExtError('language_not_found', `Idioma no encontrado: ${code}`, 404);
  return lang;
}

export async function listLanguages(userId: string) {
  return prisma.language.findMany({
    where: { userId },
    select: { id: true, code: true, name: true },
    orderBy: { name: 'asc' },
  });
}

export async function listTopics(userId: string, languageCode: string) {
  const lang = await requireLanguage(userId, languageCode);
  const topics = await prisma.topic.findMany({
    where: { languageId: lang.id },
    select: { id: true, name: true, _count: { select: { words: true } } },
    orderBy: { name: 'asc' },
  });
  return topics.map((t) => ({ id: t.id, name: t.name, wordCount: t._count.words }));
}

export async function addWords(userId: string, input: WordsInput) {
  const lang = await requireLanguage(userId, input.language);
  const result = await wordService.importForLanguage(
    lang.id,
    { topicName: input.topic ?? DEFAULT_TOPIC, words: input.words as { term: string; definition: string }[] },
    { languageWide: true }
  );
  return {
    created: result.inserted,
    duplicates: result.duplicates,
    topic: { id: result.topicId, name: result.topicName },
  };
}

export async function searchWords(userId: string, languageCode: string, rawQ: string) {
  const lang = await requireLanguage(userId, languageCode);
  const q = normalizeTerm(rawQ);
  if (!q) throw new ExtError('q_required', 'Falta el texto de búsqueda (q)', 400);
  const words = await prisma.word.findMany({
    where: { topic: { languageId: lang.id } },
    select: { term: true, definition: true, srsLevel: true, topic: { select: { name: true } } },
  });
  return words
    .map((w) => {
      const t = normalizeTerm(w.term);
      const d = normalizeTerm(w.definition);
      const rank = t === q ? 0 : t.startsWith(q) ? 1 : t.includes(q) ? 2 : d.includes(q) ? 3 : -1;
      return { w, rank };
    })
    .filter((x) => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.w.term.localeCompare(b.w.term))
    .slice(0, 20)
    .map(({ w }) => ({ term: w.term, definition: w.definition, topic: w.topic.name, srsLevel: w.srsLevel }));
}

export async function addStructures(userId: string, input: StructuresInput) {
  const lang = await requireLanguage(userId, input.language);
  const existing = await prisma.structure.findMany({
    where: { languageId: lang.id },
    select: { pattern: true },
  });
  const seen = new Set(existing.map((s) => s.pattern));
  let created = 0;
  const duplicates: { pattern: string }[] = [];
  for (const s of input.structures) {
    if (seen.has(s.pattern)) {
      duplicates.push({ pattern: s.pattern });
      continue;
    }
    seen.add(s.pattern);
    const st = await structureService.create(lang.id, {
      pattern: s.pattern,
      category: s.category ?? 'general',
      examples: [],
    });
    if (s.examples && s.examples.length > 0) {
      await structureService.replaceExamples(st.id, s.examples as { text: string; spanish?: string }[]);
    }
    created++;
  }
  return { created, duplicates };
}
