// Respaldo: convierte todo el progreso en un archivo JSON y lo revisa al volver a cargarlo.
//
// Formato 1: { app, format, createdAt, stores: { almacén: [{ key, value }] } }
// Si cambia el formato, sube BACKUP_FORMAT y convierte aquí los respaldos anteriores.

import { WORK_CHOICES } from './route.js';

export const BACKUP_APP = 'ingles-diario';
export const BACKUP_FORMAT = 1;

export function makeBackup(stores, createdAt) {
  return { app: BACKUP_APP, format: BACKUP_FORMAT, createdAt, stores };
}

export const backupName = (ts) => {
  const d = new Date(ts);
  const two = (n) => String(n).padStart(2, '0');
  return `ingles-diario-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
};

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isNum = Number.isFinite;

// Lo mínimo que la app necesita para no fallar con cada registro.
const CHECKS = {
  settings: (v, k) => k === 'app' && isObj(v) && (v.duration === undefined || [5, 8, 15].includes(v.duration)) && (v.rate === undefined || ['normal', 'slow'].includes(v.rate)) && (v.work === undefined || WORK_CHOICES.includes(v.work)),
  cards: (v) => typeof v.id === 'string' && [v.S, v.D, v.due, v.last].every(isNum),
  reviews: (v) => isNum(v.id),
  sessions: (v) => [v.id, v.day, v.total, v.correct, v.minutes].every(isNum),
  units: (v) => typeof v.id === 'string' && isNum(v.part),
  tests: (v) => [v.id, v.date].every(isNum) && typeof v.result?.global?.label === 'string',
  meta: () => true,
};

// Devuelve { stores, summary } o lanza un Error con un mensaje para mostrar.
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Ese archivo no es un respaldo de Inglés Diario.');
  }
  if (!isObj(data) || data.app !== BACKUP_APP || !isObj(data.stores)) throw new Error('Ese archivo no es un respaldo de Inglés Diario.');
  if (!(data.format <= BACKUP_FORMAT)) throw new Error('El respaldo es de una versión más nueva de la app. Actualízala y vuelve a intentarlo.');
  const stores = {};
  for (const [name, check] of Object.entries(CHECKS)) {
    const rows = data.stores[name] ?? [];
    const ok =
      Array.isArray(rows) &&
      rows.every((r) => isObj(r) && ['string', 'number'].includes(typeof r.key) && r.value != null && (name === 'meta' || (isObj(r.value) && check(r.value, r.key) && (name === 'settings' || r.value.id === r.key))));
    if (!ok) throw new Error('El respaldo está dañado o incompleto. No se cambió nada en tu progreso.');
    stores[name] = rows;
  }
  const values = (n) => stores[n].map((r) => r.value);
  const lastTest = values('tests').sort((a, b) => b.id - a.id)[0];
  return {
    stores,
    summary: { createdAt: data.createdAt, level: lastTest?.result.global.label ?? null, sessions: stores.sessions.length, cards: stores.cards.length },
  };
}
