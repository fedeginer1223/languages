> La versión canónica es la que se descarga desde la página «API» de la app (se genera en `backend/src/docs/assistantApiDoc.ts`). Este archivo es una copia generada con la URL de producción.

# LangLearn — API para asistentes

## Propósito

LangLearn es una app para aprender idiomas. Esta API permite a un asistente de IA **añadir vocabulario y estructuras (frases modelo)** a los idiomas del usuario, y consultar lo que ya existe.

## Autenticación

- Envía la clave del usuario en cada petición con la cabecera `X-API-Key: <clave>` (también vale `Authorization: Bearer <clave>`).
- La clave (`ll_…`) la crea el usuario en la página «API» de la app. Las claves son por usuario y solo ven los idiomas de ese usuario.
- Límite: 60 peticiones por minuto por clave.

## URL base

`https://languages-production-91295b55.up.railway.app/api/v1/ext`

En los ejemplos: `BASE=https://languages-production-91295b55.up.railway.app/api/v1/ext` y `KEY=<tu clave>`.

## Convenciones

- El idioma se indica con su código (`fr`, `en`…), sin distinguir mayúsculas. `GET /languages` lista los disponibles.
- En `term`, los sustantivos llevan artículo indefinido (`une tartiflette`, `un couteau`) y los verbos van en infinitivo.
- La `definition` va en español, breve; si ayuda, con una aclaración entre paréntesis.
- Si no se indica `topic`, las palabras van al tema «Vocabulario General», que se crea automáticamente.
- Duplicados: se detectan por `term` en todo el idioma (no solo en el topic), sin distinguir mayúsculas ni acentos. Los duplicados no se crean y se devuelven en el array `duplicates`.

## Endpoints

### GET /languages

Lista los idiomas del usuario. Sin parámetros.

```bash
curl -H "X-API-Key: $KEY" $BASE/languages
```

Respuesta 200:

```json
[
  { "id": "b43cf291-…", "code": "en", "name": "English" },
  { "id": "ca657ba1-…", "code": "fr", "name": "Français" }
]
```

### GET /topics

Lista los temas de un idioma.

Query: `language` (string, obligatorio): código del idioma.

```bash
curl -H "X-API-Key: $KEY" "$BASE/topics?language=fr"
```

Respuesta 200:

```json
[
  { "id": "b5e4fc5b-…", "name": "Hoteles", "wordCount": 67 },
  { "id": "9a1c0e2d-…", "name": "Vocabulario General", "wordCount": 12 }
]
```

Errores: 404 `{"error":"language_not_found"}` si falta `language` o no existe.

### POST /words

Añade palabras a un idioma. Cuerpo JSON:

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `language` | string | sí | Código del idioma |
| `topic` | string (1–200) | no | Nombre del tema; si no existe se crea. Por defecto «Vocabulario General» |
| `words` | array (1–200 elementos) | sí | Máximo 200 palabras por llamada |
| `words[].term` | string (1–200) | sí | Palabra o expresión en el idioma de estudio |
| `words[].definition` | string (1–200) | sí | Definición en español |

```bash
curl -X POST $BASE/words \
  -H "X-API-Key: $KEY" -H "Content-Type: application/json" \
  -d '{
    "language": "fr",
    "topic": "Cocina",
    "words": [
      { "term": "une tartiflette", "definition": "la tartiflette (gratinado de patatas)" },
      { "term": "un couteau", "definition": "el cuchillo" }
    ]
  }'
```

Respuesta 200:

```json
{
  "created": 1,
  "duplicates": [{ "term": "un couteau", "existingTopic": "Cocina" }],
  "topic": { "id": "9a1c0e2d-…", "name": "Cocina" }
}
```

- `created`: número de palabras nuevas insertadas.
- `duplicates`: palabras que ya existían en el idioma (no se vuelven a crear); `existingTopic` es el tema donde ya están. No las reenvíes.
- `topic`: el tema donde se añadieron las palabras.

### GET /words/search

Busca palabras ya guardadas (útil para comprobar antes de añadir). Hasta 20 coincidencias en `term` o `definition`, sin distinguir mayúsculas ni acentos, las más exactas primero.

Query: `language` (string, obligatorio) y `q` (string, obligatorio).

```bash
curl -H "X-API-Key: $KEY" "$BASE/words/search?language=fr&q=tartiflette"
```

Respuesta 200:

```json
[
  { "term": "une tartiflette", "definition": "la tartiflette (gratinado de patatas)", "topic": "Cocina", "srsLevel": 0 }
]
```

Errores: 404 `language_not_found` si falta el idioma o no existe; 400 `{"error":"q_required"}` si `q` está vacío.

### POST /structures

Añade estructuras (frases modelo con huecos). Cuerpo JSON:

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `language` | string | sí | Código del idioma |
| `structures` | array (1–100 elementos) | sí | Máximo 100 estructuras por llamada |
| `structures[].pattern` | string (1–200) | sí | Ej. `Il se peut que ___` |
| `structures[].category` | string (1–100) | no | Por defecto `general` |
| `structures[].examples` | array (máx. 30) | no | Ejemplos de uso |
| `structures[].examples[].text` | string (1–200) | sí | Frase en el idioma de estudio |
| `structures[].examples[].spanish` | string (1–200) | no | Traducción al español |

```bash
curl -X POST $BASE/structures \
  -H "X-API-Key: $KEY" -H "Content-Type: application/json" \
  -d '{
    "language": "fr",
    "structures": [
      { "pattern": "Il se peut que ___", "category": "uncertainty",
        "examples": [{ "text": "Il se peut que je sois en retard.", "spanish": "Puede que llegue tarde." }] }
    ]
  }'
```

Respuesta 200:

```json
{ "created": 1, "duplicates": [] }
```

Duplicados: por `pattern` exacto; se devuelven como `{ "pattern": "…" }` y no se crean.

## Conector MCP (ChatGPT y otros asistentes)

Además de la API REST, LangLearn expone un servidor **MCP** (Model Context Protocol, transporte Streamable HTTP, sin estado) para asistentes que soportan conectores.

- URL con la clave en la ruta (la que usa ChatGPT, con «Sin autenticación»): `https://languages-production-91295b55.up.railway.app/mcp/<clave>`
- Alternativa para clientes que permiten cabeceras: `https://languages-production-91295b55.up.railway.app/mcp` con `Authorization: Bearer <clave>` (o `X-API-Key: <clave>`).
- La URL con la clave dentro es secreta: no la compartas. Si se filtra, revoca la clave en la página «API».
- Mismo límite: 60 peticiones por minuto por clave.

Herramientas:

| Herramienta | Tipo | Descripción |
|---|---|---|
| `get_languages` | lectura | Lista los idiomas del usuario (id, code, name) |
| `get_topics` | lectura | `{ language }`: temas del idioma con nº de palabras |
| `search_words` | lectura | `{ language, q }`: busca palabras por término o definición |
| `add_words` | escritura | `{ language, topic?, words: [{ term, definition }] }`; sin `topic` van a «Vocabulario General». Devuelve `{ created, duplicates, topic }` |
| `add_structures` | escritura | `{ language, structures: [{ pattern, category?, examples? }] }`. Devuelve `{ created, duplicates }` |

Cómo conectarlo en ChatGPT:

1. Ajustes → Apps y conectores (o «Conectores») → Ajustes avanzados → activa el **Modo desarrollador**.
2. Crear → nombre «LangLearn»; URL del servidor MCP: `https://languages-production-91295b55.up.railway.app/mcp/<clave>`; Autenticación: «Sin autenticación» → Crear.
3. En un chat, activa el conector LangLearn y pide, por ejemplo: «añade estas palabras a francés: …».

Las herramientas de escritura (`add_words`, `add_structures`) piden confirmación por defecto en ChatGPT antes de ejecutarse.

## Errores

| Código | Significado |
|---|---|
| 400 | Validación: cuerpo o parámetros inválidos (`{"error":"Validation error","details":{…}}`) |
| 401 | Clave ausente, inválida o revocada (`{"error":"Invalid API key"}`) |
| 404 | Idioma no encontrado (`{"error":"language_not_found"}`) |
| 429 | Límite superado: más de 60 peticiones por minuto |

Ante un 401, avisa al usuario de que revise su clave; no reintentes en bucle. Ante un 429, espera un minuto.

## Flujo recomendado para el asistente

1. `GET /languages` para obtener el código del idioma (`fr`, `en`…).
2. Opcional: `GET /topics?language=<código>` para reutilizar un tema existente.
3. `POST /words` en lotes (hasta 200 palabras por llamada). Si hay `duplicates`, cuéntaselos al usuario sin reenviarlos.
4. Responde con un resumen corto: cuántas se crearon y en qué tema.
