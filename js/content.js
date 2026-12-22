import { indexUnits } from './core/session.js';

// Carga del contenido JSON (desde la caché del service worker si no hay red).

async function json(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`No se pudo cargar ${path}`);
  return res.json();
}

export async function loadContent() {
  const manifest = await json('content/manifest.json');
  const files = await Promise.all(manifest.placement.map((f) => json(`content/${f}`)));
  const placement = { items: [], passages: [] };
  for (const f of files) {
    placement.items.push(...f.items);
    placement.passages.push(...f.passages);
  }
  return {
    version: manifest.contentVersion,
    placement,
    passagesById: new Map(placement.passages.map((p) => [p.id, p])),
    itemsById: new Map(placement.items.map((i) => [i.id, i])),
    selfassess: await json(`content/${manifest.selfassess}`),
    audio: await json('audio/index.json'),
    index: indexUnits(await Promise.all(manifest.units.map((f) => json(`content/${f}`)))),
  };
}
