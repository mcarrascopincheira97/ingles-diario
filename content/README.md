# Esquema del contenido

Todo el contenido vive en archivos JSON dentro de `content/`. La lógica de la app no
cambia al agregar contenido. Después de editar, ejecuta siempre:

```
node tools/validate.mjs
```

Variante de inglés: **americano (en-US)** en todo el contenido. No mezclar con británico
(usar *schedule*, *vacation*, *parking lot*, *fill out*, *toward*, *the staff was*…).

## `manifest.json`

| Campo | Tipo | Descripción |
|---|---|---|
| `contentVersion` | número | Súbelo cuando cambies contenido. |
| `variant` | texto | Siempre `"en-US"`. |
| `placement` | lista de rutas | Archivos del banco del test de nivel. |
| `selfassess` | ruta | Descriptores de autoevaluación. |

Si agregas un archivo, súmalo también a `ASSETS` en `sw.js` (el validador lo revisa).

## Banco del test de nivel: `placement/<nivel>.json`

```json
{
  "level": "B1",
  "passages": [
    { "id": "pl-b1-p3", "topic": "work", "text": "Texto en inglés…" }
  ],
  "items": [
    {
      "id": "pl-b1-gra-01",
      "level": "B1",
      "skill": "grammar",
      "topic": "work",
      "type": "mcq",
      "focus": "Present perfect con since/for",
      "prompt": "I ___ here since 2019.",
      "options": ["have worked", "work", "worked", "am working"],
      "answer": "have worked",
      "explanation": "Con since para algo que empezó en el pasado y sigue hoy, usamos present perfect."
    }
  ]
}
```

| Campo | Obligatorio | Valores / reglas |
|---|---|---|
| `id` | sí | Único en todo el contenido. Formato `pl-<nivel>-<hab>-<nn>`. |
| `level` | sí | `A1` `A2` `B1` `B2` `C1`. Igual al del archivo. |
| `skill` | sí | `vocabulary` `grammar` `reading` `listening`. |
| `topic` | sí | `general` o `work`. |
| `type` | sí | `mcq` (opción múltiple). |
| `focus` | sí | Tema en español, corto. Se usa para calcular las 3 brechas principales. |
| `prompt` | sí | Pregunta en inglés. `___` marca el espacio a completar. |
| `options` | sí | De 3 a 5 opciones, sin repetir. La app las baraja. |
| `answer` | sí | Debe ser exactamente una de las `options`. |
| `explanation` | sí | 1 o 2 líneas en español. |
| `audio` | solo escucha | Texto que lee la voz, o lista de líneas para un diálogo (se alternan dos voces). Si lo cambias, genera su audio con `tools/make-audio.mjs`; el validador avisa si falta. |
| `passageId` | solo lectura | ID de un texto de `passages`. Cada texto tiene 1 o 2 preguntas. |

Reglas de calidad: una sola respuesta correcta, distractores plausibles, nada de relleno.

## Autoevaluación: `selfassess.json`

`speaking` y `writing`, cada uno con `title` y `levels`: exactamente 3 frases «Puedo…»
por nivel (A1 a C1), en español.

Las unidades de la ruta y las sesiones diarias se documentarán aquí en las etapas (b) y (c).
