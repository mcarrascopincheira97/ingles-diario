// Punto de entrada: arranque, navegación entre pantallas y actualizaciones.

import { openDB, get, put, del, getAll, clearAll, dumpAll, restoreAll, loadSettings, saveSettings, requestPersistence } from './db.js';
import { loadContent } from './content.js';
import * as audio from './audio.js';
import { h, btn } from './ui/dom.js';
import * as welcome from './ui/screens/welcome.js';
import * as test from './ui/screens/test.js';
import * as selfassess from './ui/screens/selfassess.js';
import * as result from './ui/screens/result.js';
import * as session from './ui/screens/session.js';
import * as listening from './ui/screens/listening.js';
import * as home from './ui/screens/home.js';
import * as route from './ui/screens/route.js';
import * as progress from './ui/screens/progress.js';
import * as settings from './ui/screens/settings.js';

const SCREENS = { welcome, test, selfassess, result, session, listening, home, route, progress, settings };
const TABS = [
  ['home', 'Inicio'],
  ['route', 'Ruta'],
  ['progress', 'Progreso'],
  ['settings', 'Ajustes'],
];
// Pantallas donde es seguro recargar para aplicar una versión nueva.
const SAFE_TO_UPDATE = new Set(['home', 'route', 'progress', 'settings', 'welcome']);

let current = null;
let cleanup = null;
let swRegistration = null;

const ctx = {
  settings: null,
  content: null,
  audio,
  db: { get, put, del, getAll, clearAll, dumpAll, restoreAll },
  go,
  async saveSettings(patch) {
    ctx.settings = { ...ctx.settings, ...patch };
    await saveSettings(ctx.settings);
  },
  async tests() {
    return (await getAll('tests')).sort((a, b) => b.id - a.id);
  },
};

async function go(name, params = {}) {
  if (cleanup) {
    try {
      cleanup();
    } catch {
      /* nada */
    }
    cleanup = null;
  }
  audio.stop();
  current = name;
  const root = document.getElementById('screen');
  root.replaceChildren();
  const tabbed = TABS.some(([id]) => id === name);
  renderTabs(tabbed ? name : null);
  document.getElementById('app').classList.toggle('with-tabs', tabbed);
  const ret = await SCREENS[name].render(root, ctx, params);
  if (current !== name) return; // la pantalla redirigió a otra
  cleanup = ret || null;
  window.scrollTo(0, 0);
  root.querySelector('h1')?.focus();
  if (SAFE_TO_UPDATE.has(name)) applyWaitingUpdate();
}

function renderTabs(active) {
  const nav = document.getElementById('tabs');
  nav.hidden = !active;
  if (!active) return;
  nav.replaceChildren(
    ...TABS.map(([id, label]) => {
      const b = h('button', { type: 'button', 'aria-current': id === active ? 'page' : null, onClick: () => id !== active && go(id) });
      b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICONS[id]}</svg>`;
      b.append(h('span', {}, label));
      return b;
    }),
  );
}

// Íconos de línea para las pestañas (decorativos; el texto da el nombre).
const TAB_ICONS = {
  home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z"/>',
  route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16"/>',
  progress: '<path d="M4 20h16"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
};

// ---------- Service worker: funcionamiento sin conexión y actualizaciones ----------
// Una versión nueva se descarga en segundo plano y se aplica solo cuando estás en
// una pantalla tranquila (nunca en medio de un test o una sesión). Tu progreso
// está en IndexedDB, que no se toca al actualizar.
function applyWaitingUpdate() {
  if (swRegistration?.waiting) swRegistration.waiting.postMessage('SKIP_WAITING');
}

// Si la descarga de audios quedó a medias, continúa donde iba.
function completeAudio() {
  navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage('ADD_AUDIO'));
}

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const hadController = Boolean(navigator.serviceWorker.controller);
    swRegistration = await navigator.serviceWorker.register('./sw.js');
    const watchInstall = () => {
      const nw = swRegistration.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && SAFE_TO_UPDATE.has(current)) applyWaitingUpdate();
      });
    };
    swRegistration.addEventListener('updatefound', watchInstall);
    watchInstall(); // la descarga pudo empezar antes de llegar aquí
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    // iOS no recarga la app al volver a ella: revisamos si hay versión nueva.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      swRegistration.update().catch(() => {});
      completeAudio();
    });
    if (SAFE_TO_UPDATE.has(current)) applyWaitingUpdate();
    completeAudio();
  } catch (e) {
    console.warn('Service worker no registrado:', e);
  }
}

async function boot() {
  const root = document.getElementById('screen');
  try {
    await openDB();
    requestPersistence();
    ctx.settings = await loadSettings();
    ctx.content = await loadContent();
    audio.init(ctx.content.audio);
    const tests = await getAll('tests');
    await go(tests.length ? 'home' : 'welcome');
  } catch (e) {
    console.error(e);
    root.replaceChildren(
      h('div', { class: 'screen-body' },
        h('h1', { tabindex: -1 }, 'No se pudo abrir la app'),
        h('p', {}, 'Revisa tu conexión la primera vez que abres la app. Si el problema sigue, cierra la app y ábrela de nuevo.'),
        h('p', { class: 'muted small' }, String(e.message || e)),
      ),
      h('div', { class: 'actions' }, btn('Reintentar', () => location.reload())),
    );
  }
  registerSW();
}

boot();
