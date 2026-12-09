import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  ExtError,
  wordsShape,
  structuresShape,
  searchShape,
  topicsShape,
  listLanguages,
  listTopics,
  addWords,
  searchWords,
  addStructures,
} from '../services/extService';

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

async function run(fn: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(await fn()) }] };
  } catch (err) {
    const message = err instanceof ExtError ? err.message : 'Error interno al ejecutar la herramienta';
    if (!(err instanceof ExtError)) console.error('[mcp] tool error:', err);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

export function buildMcpServer(userId: string): McpServer {
  const server = new McpServer({ name: 'langlearn', version: '1.0.0' });

  server.registerTool(
    'get_languages',
    {
      title: 'Listar idiomas',
      description:
        'Lista los idiomas que el usuario está aprendiendo en LangLearn (id, code, name). Llámala primero para obtener el código del idioma (fr, en…) que necesitan el resto de herramientas.',
      annotations: { readOnlyHint: true },
    },
    async () => run(() => listLanguages(userId))
  );

  server.registerTool(
    'get_topics',
    {
      title: 'Listar temas de un idioma',
      description:
        'Lista los temas (topics) de un idioma con su número de palabras. Útil para reutilizar un tema existente antes de añadir palabras.',
      inputSchema: topicsShape,
      annotations: { readOnlyHint: true },
    },
    async ({ language }) => run(() => listTopics(userId, language))
  );

  server.registerTool(
    'search_words',
    {
      title: 'Buscar palabras',
      description:
        'Busca palabras ya guardadas en un idioma, por término o por definición (máximo 20 resultados, ordenados por relevancia). Úsala para comprobar si una palabra ya existe.',
      inputSchema: searchShape,
      annotations: { readOnlyHint: true },
    },
    async ({ language, q }) => run(() => searchWords(userId, language, q))
  );

  server.registerTool(
    'add_words',
    {
      title: 'Añadir palabras',
      description:
        'Añade vocabulario a un idioma del usuario (hasta 200 palabras por llamada). Cada palabra lleva "term" (sustantivos con artículo indefinido, verbos en infinitivo) y "definition" (breve, en español). Si NO se indica "topic", las palabras se guardan en el tema "Vocabulario General", que se crea automáticamente. Los duplicados (por término, en todo el idioma) no se crean y se devuelven en "duplicates". Devuelve { created, duplicates, topic }.',
      inputSchema: wordsShape,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => run(() => addWords(userId, args))
  );

  server.registerTool(
    'add_structures',
    {
      title: 'Añadir estructuras',
      description:
        'Añade estructuras / frases modelo a un idioma del usuario (hasta 100 por llamada). Cada una lleva "pattern", "category" opcional (por defecto "general") y "examples" opcionales [{ text, spanish }]. Los duplicados (mismo pattern exacto) no se crean y se devuelven en "duplicates". Devuelve { created, duplicates }.',
      inputSchema: structuresShape,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => run(() => addStructures(userId, args))
  );

  return server;
}
