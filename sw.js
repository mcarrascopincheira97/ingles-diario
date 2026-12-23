// Service worker: guarda la app y el contenido en el teléfono para usarla sin conexión.
//
// AL PUBLICAR UNA VERSIÓN NUEVA: cambia VERSION (por ejemplo 'e-2' → 'e-3').
// Así el teléfono descarga los archivos nuevos. Tu progreso no se toca: vive en
// IndexedDB, separado de esta caché.
// Si agregas un archivo (por ejemplo un JSON de contenido), súmalo a ASSETS.
// El validador (node tools/validate.mjs) avisa si falta alguno.

const VERSION = 'e-2';
const CACHE = `ingles-${VERSION}`;
// Los audios van aparte: al actualizar solo se descargan los nuevos.
const AUDIO_CACHE = 'audio-ingles';

const ASSETS = [
  './',
  'index.html',
  'app.css',
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/app.js',
  'js/db.js',
  'js/audio.js',
  'js/content.js',
  'js/core/constants.js',
  'js/core/rng.js',
  'js/core/placement.js',
  'js/core/level.js',
  'js/core/normalize.js',
  'js/core/dates.js',
  'js/core/srs.js',
  'js/core/exercise.js',
  'js/core/session.js',
  'js/core/route.js',
  'js/core/streak.js',
  'js/core/listening.js',
  'js/core/backup.js',
  'js/ui/dom.js',
  'js/ui/restore.js',
  'js/ui/screens/welcome.js',
  'js/ui/screens/test.js',
  'js/ui/screens/selfassess.js',
  'js/ui/screens/result.js',
  'js/ui/screens/session.js',
  'js/ui/screens/listening.js',
  'js/ui/screens/home.js',
  'js/ui/screens/route.js',
  'js/ui/screens/progress.js',
  'js/ui/screens/settings.js',
  'content/manifest.json',
  'content/selfassess.json',
  'content/placement/a1.json',
  'content/placement/a2.json',
  'content/placement/b1.json',
  'content/placement/b2.json',
  'content/placement/c1.json',
  'content/units/b2-u1.json',
  'content/units/b2-u2.json',
  'content/units/b2-u3.json',
  'content/units/b2-u4.json',
  'content/units/b2-u5.json',
  'content/units/b2-u6.json',
  'content/units/b2-u7.json',
  'content/units/b2-u8.json',
  'audio/index.json',
];

self.addEventListener('install', (event) => {
  // La instalación no espera los audios: así la versión nueva queda lista en segundos.
  // Los audios los pide la app al abrirse (ADD_AUDIO).
  // cache: 'reload' evita copiar versiones viejas desde la caché HTTP de GitHub Pages.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(activateOverFirstVersions),
  );
});

// Las primeras versiones (a-1 a a-3) podían dejar la versión nueva esperando sin
// activarla. Si el teléfono viene de una de ellas, se activa sin esperar el aviso.
async function activateOverFirstVersions() {
  if ((await caches.keys()).some((k) => k.startsWith('ingles-a-'))) await self.skipWaiting();
}

async function audioFiles() {
  const res = await (await caches.open(CACHE)).match('audio/index.json');
  return Object.values(await res.json()).map((f) => `audio/${f}`);
}

// Cada nombre incluye una huella del contenido: si el nombre ya está, no cambió.
// Se guardan de a poco; si se corta la conexión, lo ya descargado queda y se
// retoma la próxima vez que abras la app.
let adding = null;
function addMissingAudio() {
  adding ??= (async () => {
    const cache = await caches.open(AUDIO_CACHE);
    const have = new Set((await cache.keys()).map((r) => r.url));
    const missing = (await audioFiles()).filter((f) => !have.has(new URL(f, self.location).href));
    // Si llegó una versión nueva, se detiene: mientras descarga, no la deja activarse.
    // La versión nueva sigue con lo que falte.
    const updating = () => self.registration.installing || self.registration.waiting;
    while (missing.length && !updating()) await Promise.all(missing.splice(0, 6).map((f) => cache.add(f)));
  })().finally(() => (adding = null));
  return adding;
}

async function removeOldAudio() {
  const cache = await caches.open(AUDIO_CACHE);
  const keep = new Set((await audioFiles()).map((f) => new URL(f, self.location).href));
  for (const req of await cache.keys()) if (!keep.has(req.url)) await cache.delete(req);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ingles-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(removeOldAudio)
      .then(() => self.clients.claim()),
  );
});

// La app pide activar la versión nueva cuando estás en una pantalla tranquila,
// y completar los audios que falten cada vez que se abre.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'ADD_AUDIO') event.waitUntil(addMissingAudio().catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(caches.match('index.html').then((r) => r || fetch(req)));
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});
