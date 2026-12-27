# Plan de cambios

Objetivos: entrenamientos fiables y retomables, app usable desde el móvil, y aprender
estructuras/frases para **usarlas en mis redacciones**. Todo tiene que ser
práctico y fácil (si cuesta, no se practica) y **reversible** mientras iteramos.

Se avanza fase a fase (A, B, y luego 0, 1, 2…). Cada fase = un commit, probado en local con capturas antes de pasar a la siguiente.
Push solo con autorización explícita.

---

## Principios

- **Fácil**: sesiones cortas (~5 estructuras), una pantalla por ejercicio, Enter para enviar,
  si fallas ves la respuesta y sigues. Sin tiempo límite.
- **Reversible**: solo cambios aditivos. No se borran tablas, columnas ni datos.
  El modo actual (traducir frases fijas con tiempo) queda desactivado tras un ajuste, no eliminado.
- **UI**: mismo estilo actual (Linear/zinc), cambios pequeños, una pantalla cada vez.

## Los 3 escalones de una estructura

| Escalón | Dónde | Ejercicio | Sube cuando |
|---|---|---|---|
| 1. Rellenar hueco | Entrenamiento | Párrafo corto generado por la IA con la estructura eliminada; la escribo | Acierto |
| 2. Frase libre | Entrenamiento | Tema tipo redacción ("El teletrabajo — usa *il n'en reste pas moins que*"); escribo mi frase; la IA valida uso + naturalidad y da versión mejorada | Uso válido |
| 3. En redacción | Redacciones | La app sugiere 2–3 estructuras al escribir; la corrección detecta si las usé bien | Uso correcto en una redacción = repaso más fuerte |

- Acierto → sube nivel SRS (y escalón según nivel). Fallo → baja un escalón, nunca a cero.
- Mapeo propuesto nivel SRS → escalón: 0–1 = hueco, 2+ = frase libre. El escalón 3 no sustituye
  al 2; es un repaso extra que espacia mucho cuando se usa bien.

---

## Fase A — Entrenamientos: fin de repaso real y retomar durante el día

Aplica a todos los entrenamientos (vocabulario, verbos, estructuras).

Problema 1: la pantalla de la estrella ("¡Repaso completado!") sale sin haber terminado.
- Causa probable (`SrsTrainingPage`): la estrella sale al acabar la **sesión** (tamaño 30),
  no el **repaso del día**. Si quedan palabras pendientes solo aparece un aviso ámbar debajo.
  Además el contador "quedan X" se calcula con datos aún sin refrescar.
- [x] Reproducir en local para confirmar la causa antes de tocar nada.
- [x] Dos pantallas distintas:
  - **Bloque terminado** (quedan pendientes hoy): "Llevas N · quedan X para hoy" + `Seguir` / `Dejar para luego`. Sin estrella.
  - **Repaso del día completado** (0 pendientes, confirmado tras refrescar): la estrella.

Problema 2: poder retomar el repaso a lo largo del día.
- El avance de cada palabra ya se guarda en el servidor al acertarla, así que lo hecho no se pierde.
- Lo que se pierde es la sesión en curso: hoy se guarda en `sessionStorage` (se borra al cerrar la pestaña)
  y verbos/estructuras no guardan nada.
- [x] Guardar la sesión en curso **en el servidor** (tabla `training_progress`), válida hasta el final del día
      (Europe/Madrid) → se puede retomar desde cualquier dispositivo.
- [x] Al volver: "Tienes un repaso a medias (N de M) · Retomar / Empezar de nuevo".
- [x] Mismo mecanismo en verbos y estructuras (helper compartido).

## Fase B — Usable desde el móvil

Problema confirmado: en los entrenamientos, tras fallar, el paso siguiente solo se activa con la tecla
Enter ("Pulsa Enter para volver a escribirla", "Enter para continuar"), escuchando el teclado de la ventana.
En el móvil, con el teclado cerrado, no hay Enter → te quedas atascado.

Entrenamientos (vocabulario, verbos, estructuras, errores)
- [x] Todo paso que hoy depende de Enter tiene también un **botón visible** grande (Continuar / Reintentar / Siguiente).
      Enter sigue funcionando en ordenador.
- [x] Inputs con `enterKeyHint` ("next"/"done") y sin autocorrección/mayúscula automática
      (`autoCapitalize="off"`, `autoCorrect="off"`, `spellCheck={false}`) para no falsear respuestas.
- [x] El foco vuelve al input al pasar de palabra (teclado abierto sin tocar).
- [x] Botones de opción múltiple y de caracteres especiales (é, à, ç…) con tamaño táctil (≥ 44 px).
- [x] Textos de ayuda: "Pulsa Enter" solo en pantallas con teclado físico; en móvil no se muestran.

Resto de la app
- [x] Revisar pantalla a pantalla a 375 px de ancho (iPhone) con capturas: listas de palabras,
      detalle de idioma, redacciones, estructuras, API, diálogos (importar, marcar…).
- [x] Nada se sale horizontalmente; tablas → tarjetas o scroll; diálogos caben en pantalla.
- [x] El menú lateral ya se pliega en móvil; comprobar que funciona bien.

Opcional (más adelante)
- [ ] PWA: añadir a pantalla de inicio como si fuera una app.

## Fase 0 — Preparación (reversible)

- [x] Ajuste `STRUCTURE_TRAINING_MODE` (`ladder` | `legacy`), variable de entorno del backend, por defecto `ladder`.
      `legacy` = comportamiento actual intacto (solo traducir).
- [ ] Nada de migraciones destructivas. `StructureExample`, `StructureAttempt` y el modo traducir se quedan.

## Fase 1 — Escalón 1: rellenar hueco (hecho)

Implementado de forma más simple que lo planeado: en vez de un párrafo nuevo por ejercicio, la IA
convierte **una vez** cada frase de ejemplo en hueco (`gapText`/`gapAnswer`/`gapHint` en
`structure_examples`, columnas opcionales) y se reutiliza. Nivel 0–1 → hueco; nivel 2+ → traducir
(hasta que exista la Fase 2). Acierto exacto no llama a la IA; si no coincide, el juez actual decide
(válida / casi = desliz menor / inválida). Al fallar se escribe lo que faltaba. La estructura no se
muestra mientras respondes (sería la respuesta).

Backend
- [ ] `structureAiService`: generar párrafo corto (2–3 frases) con la estructura y devolverlo con
      el hueco marcado + la solución.
- [ ] `structureSrsService`: validar respuesta. Comparación normalizada primero (acentos/mayúsculas);
      si no coincide exacto, la IA decide si es variante válida (p. ej. concordancia distinta).
- [ ] Guardar intento en `StructureAttempt` (añadir campo `exercise` = `gap` | `free` | `translate` | `essay`, nullable → aditivo).

Frontend
- [ ] `StructureSrsTrainingPage`: pantalla de hueco (párrafo, input en línea, Enter, feedback, Siguiente).

## Fase 2 — Escalón 2: frase libre

Backend
- [ ] Generar tema corto relacionado con tipos de redacción (synthèse, argumentation, lettre…).
- [ ] Juez IA: `valid` | `awkward` | `invalid` + versión mejorada + nota breve en español.
      Reutiliza el juez actual (`judge`) adaptando el prompt.

Frontend
- [ ] Pantalla de frase libre: tema + estructura visibles, textarea, Enter, feedback con versión mejorada.
- [ ] Sesión mezcla escalones según lo que toque repasar.

## Fase 3 — Escalón 3: estructuras en redacciones

Backend
- [ ] Nueva tabla `EssayStructureRequest` (espejo de `EssayGrammarRequest`: essayId, structureId,
      used, correct, snippet, note). Migración aditiva.
- [ ] Al crear redacción: sugerir 2–3 estructuras en escalón 2 con repaso pendiente.
- [ ] `correctEssay`: la IA indica si cada estructura sugerida se usó y si está bien → actualizar SRS.

Frontend
- [ ] `EssaysPage`: chips con las estructuras sugeridas al escribir; en la corrección, ✓/✗ por estructura.

## Fase 4 — Retención de redacciones

Regla: se conservan **íntegras las últimas 15 redacciones** por idioma. De todas se conservan
siempre los errores y analíticas.

- Los errores cuelgan de `EssayCorrection` → `Essay` con borrado en cascada, así que **no se borran filas**:
  en las redacciones fuera de las 15 últimas se vacían `originalText`, `correctedText` y `feedback`.
  Se mantienen título, tipo, fecha, `Error` (con fragmento original/corregido) y peticiones de gramática/estructuras.
- [ ] Antes de la primera limpieza: copia de seguridad completa de redacciones a `backend/backups/` (gitignored).
- [ ] Limpieza automática tras crear/corregir una redacción.
- [ ] UI: redacciones antiguas se muestran como "Texto archivado" con sus errores visibles.

**Decisión pendiente**: vaciar texto de verdad (irreversible, ahorro mínimo: pocos KB por redacción)
o solo ocultar las antiguas en la lista (reversible, nada se pierde).

## Fase 5 (opcional) — Capturar estructuras desde correcciones

- [ ] En la corrección de una redacción, botón "Guardar como estructura" sobre una sugerencia de la IA.

---

## Cómo revertir

- Escalones 1–2: `STRUCTURE_TRAINING_MODE=legacy` o `git revert` del commit de la fase.
- Fase 3: revert del commit; la tabla nueva puede quedarse sin uso.
- Fase 4: si solo se ocultan, revert. Si se vacía texto, restaurar desde la copia de seguridad.
