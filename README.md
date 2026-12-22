# Inglés Diario

App para practicar inglés general y de trabajo todos los días, de A1 a C1.
Funciona en el iPhone como una app instalada desde Safari, sin conexión, sin
registro y sin enviar datos a ninguna parte.

> Estado: test de nivel y sesión diaria con 4 unidades de nivel B2. Faltan el modo de escucha y el respaldo.
> Este README se completará al final con las instrucciones de respaldo.

---

## 1. Publicar la app (una sola vez)

La app se publica gratis en **GitHub Pages**. No necesitas saber programar.

### 1.1 Crear la cuenta de GitHub
1. Entra a <https://github.com> y toca **Sign up**.
2. Sigue los pasos (correo, contraseña y nombre de usuario). Anota tu nombre de usuario.

### 1.2 Crear el repositorio (la carpeta en internet)
1. Ya con la sesión iniciada, toca el **+** de arriba a la derecha → **New repository**.
2. En *Repository name* escribe: `ingles-diario`.
3. Marca **Public**. GitHub Pages gratis lo exige. Solo queda público el código de la
   app: tu progreso nunca sale del teléfono.
4. Toca **Create repository**.

### 1.3 Subir los archivos
Hazlo desde el computador: es mucho más fácil que desde el teléfono.

1. En la página del repositorio toca **uploading an existing file** (o **Add file → Upload files**).
2. Abre la carpeta de la app en el Explorador de Windows. Selecciona **todo lo que hay dentro**
   (`index.html`, `app.css`, `sw.js`, `manifest.webmanifest`, y las carpetas `js`,
   `content`, `icons`, `tools`, `tests`) y arrástralo a la página.
   No subas la carpeta `.claude`, si la ves.
3. Espera a que terminen de subir y toca **Commit changes**.

### 1.4 Activar GitHub Pages
1. En el repositorio ve a **Settings** → **Pages** (menú de la izquierda).
2. En *Source* elige **Deploy from a branch**.
3. En *Branch* elige **main** y la carpeta **/ (root)**. Toca **Save**.
4. Espera 1 o 2 minutos y recarga la página. Arriba aparecerá la dirección de tu app:
   `https://TU-USUARIO.github.io/ingles-diario/`

## 2. Instalar en el iPhone

1. Abre **Safari** (no Chrome) y entra a `https://TU-USUARIO.github.io/ingles-diario/`.
2. Espera a que cargue por completo, con la conexión encendida.
3. Toca **Compartir** (el cuadrado con la flecha) → **Agregar a pantalla de inicio**.
4. Si aparece la opción **Abrir como app web**, déjala activada. Toca **Agregar**.
5. Abre la app **desde el ícono** de la pantalla de inicio, no desde Safari.
   Importante: Safari y la app instalada guardan los datos **por separado**.

Los audios en inglés vienen dentro de la app: no hay que descargar ninguna voz en el iPhone.

## 3. Publicar una actualización

Cuando te entregue una versión nueva, ya vendrá con el número de versión cambiado
dentro de `sw.js`.

1. En el repositorio toca **Add file → Upload files**.
2. Arrastra los archivos y carpetas nuevos o modificados. Los que tengan el mismo nombre se reemplazan.
3. Toca **Commit changes** y espera 1 o 2 minutos.
4. En el iPhone abre la app con conexión. La versión nueva se descarga sola y se aplica
   la próxima vez que estés en Inicio, Ruta, Progreso o Ajustes, nunca en medio de un test.
   Si no la ves, cierra la app por completo y ábrela de nuevo.

Tu progreso **no se pierde** al actualizar: está guardado aparte (IndexedDB).
Ojo: si **borras el ícono** de la app, iOS borra también tu progreso.

## 4. Respaldo e importación
Todavía no está disponible. Mientras tanto, no borres el ícono de la app: se perdería tu progreso.

---

## Para mantenimiento (opcional)

Requiere [Node.js](https://nodejs.org) en el computador.

| Comando | Para qué sirve |
|---|---|
| `node tools/serve.mjs` | Abre la app en <http://localhost:8080> para probarla en el computador. |
| `node tools/validate.mjs` | Revisa el contenido JSON (esquema, IDs, respuestas, distribución). |
| `node --test tests/*.test.mjs` | Ejecuta los tests unitarios. |
| `node tools/make-icons.mjs` | Regenera los íconos. |
| `node tools/make-audio.mjs <carpeta>` | Genera los audios que falten. Necesita la voz Kokoro descargada (ver el inicio del archivo). |

Las voces son de [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (licencia Apache 2.0):
Heart como voz principal y Michael como segunda voz en los diálogos. Son voces sintéticas.

Estructura:

```
index.html, app.css, manifest.webmanifest, sw.js   base de la PWA
js/core/        lógica pura (test adaptativo, nivel, normalización)
js/ui/screens/  pantallas
js/db.js        IndexedDB con esquema versionado y migraciones
js/audio.js     reproduce los audios en inglés pregrabados
audio/          audios MP3 y su índice (los crea tools/make-audio.mjs)
content/        contenido JSON (esquema en content/README.md)
tools/          validador, servidor local, generador de íconos
tests/          tests unitarios (node --test)
```
