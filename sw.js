// Service worker: guarda la app y el contenido en el teléfono para usarla sin conexión.
//
// AL PUBLICAR UNA VERSIÓN NUEVA: cambia VERSION (por ejemplo 'a-1' → 'a-2').
// Así el teléfono descarga los archivos nuevos. Tu progreso no se toca: vive en
// IndexedDB, separado de esta caché.
// Si agregas un archivo (por ejemplo un JSON de contenido), súmalo a ASSETS.
// El validador (node tools/validate.mjs) avisa si falta alguno.

const VERSION = 'a-1';
const CACHE = `ingles-${VERSION}`;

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
  'js/tts.js',
  'js/content.js',
  'js/core/constants.js',
  'js/core/rng.js',
  'js/core/placement.js',
  'js/core/level.js',
  'js/core/normalize.js',
  'js/ui/dom.js',
  'js/ui/screens/welcome.js',
  'js/ui/screens/test.js',
  'js/ui/screens/selfassess.js',
  'js/ui/screens/result.js',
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
];

self.addEventListener('install', (event) => {
  // cache: 'reload' evita copiar versiones viejas desde la caché HTTP de GitHub Pages.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ingles-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// La app pide activar la versión nueva cuando estás en una pantalla tranquila.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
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
