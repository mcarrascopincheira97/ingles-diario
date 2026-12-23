# Inglés Diario

App para practicar inglés general y de trabajo todos los días, de A1 a C1.
Funciona en el iPhone como una app instalada desde Safari, sin conexión, sin
registro y sin enviar datos a ninguna parte.

> Estado: test de nivel, sesión diaria con 8 unidades de nivel B2, racha, modo escucha y respaldo.
> Faltan las unidades de los otros niveles.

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
   Los audios nuevos bajan después: déjala abierta un par de minutos con wifi. Lo que falte
   se sigue descargando cada vez que la abras.

Tu progreso **no se pierde** al actualizar: está guardado aparte (IndexedDB).
Ojo: si **borras el ícono** de la app, iOS borra también tu progreso.

## 4. Respaldo y restauración

**Guardar:** en la app, **Ajustes → Guardar respaldo → Guardar en Archivos**. Elige una carpeta
de iCloud Drive para no perderlo si cambias de teléfono. Conviene hacerlo una vez a la semana.

**Restaurar:** **Ajustes → Restaurar respaldo** y elige el archivo `ingles-diario-FECHA.json`.
Reemplaza todo el progreso actual. En una instalación nueva, toca
**Ya tengo un respaldo** en la primera pantalla: no hace falta repetir el test.

La app no envía el archivo a ninguna parte: tú eliges dónde queda.

## 5. Recordatorio diario

La app no envía avisos. En el iPhone, la app **Atajos** puede hacerlo:
**Automatización → + → Hora del día**, elige la hora, **Diariamente** y **Ejecutar inmediatamente**.
Agrega la acción **Mostrar notificación** con el texto «Hora de practicar inglés».
No uses «Abrir URL»: abre Safari, y ahí no está tu progreso.

## 6. Modo escucha

Desde Inicio, 10, 20 o 30 minutos de frases: inglés, pausa, español, inglés.
La app debe quedar abierta en pantalla: iOS puede cortar el audio de una app web al
bloquear el teléfono o cambiar de app.

## 7. Racha y contenido de trabajo

- **Racha:** cuenta los días en que practicaste. Un día perdido no la rompe si retomas al
  siguiente; dos días seguidos sin practicar, sí. El modo escucha también cuenta.
- **Contenido de trabajo** (Ajustes): 15, 30, 50 o 70% de las lecciones. Cambia la versión de las
  lecciones que vienen; lo que ya empezaste se mantiene.

## 8. Qué revisar en el iPhone después de una actualización

- [ ] Se abre desde el ícono, y en Ajustes aparece la versión nueva.
- [ ] El progreso anterior sigue ahí.
- [ ] En modo avión se puede empezar una sesión y suena el audio.
- [ ] El teclado no tapa el botón «Comprobar».
- [ ] El modo escucha pasa de una frase a otra solo y la pantalla no se apaga.
- [ ] «Guardar respaldo» abre el menú de compartir y el archivo queda en Archivos.
- [ ] «Restaurar respaldo» acepta ese archivo y recupera el progreso.

---

## Para mantenimiento (opcional)

Requiere [Node.js](https://nodejs.org) en el computador.

| Comando | Para qué sirve |
|---|---|
| `node tools/serve.mjs` | Abre la app en <http://localhost:8080> para probarla en el computador. |
| `node tools/validate.mjs` | Revisa el contenido JSON (esquema, IDs, respuestas, distribución). |
| `node --test tests/*.test.mjs` | Ejecuta los tests unitarios. |
| `node tools/make-icons.mjs` | Regenera los íconos. |
| `node tools/make-audio.mjs <carpeta>` | Genera los audios que falten, en inglés y español. Necesita la voz Kokoro descargada (ver el inicio del archivo). |

Las voces son de [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (licencia Apache 2.0):
Heart como voz principal, Michael como segunda voz en los diálogos y Dora para el español. Son voces sintéticas.

Estructura:

```
index.html, app.css, manifest.webmanifest, sw.js   base de la PWA
js/core/        lógica pura (test, sesión, repaso, modo escucha, respaldo)
js/ui/screens/  pantallas
js/db.js        IndexedDB con esquema versionado y migraciones
js/audio.js     reproduce los audios en inglés pregrabados
audio/          audios MP3 y su índice (los crea tools/make-audio.mjs)
content/        contenido JSON (esquema en content/README.md)
tools/          validador, servidor local, generador de íconos
tests/          tests unitarios (node --test)
```
