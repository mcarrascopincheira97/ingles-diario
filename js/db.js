// Almacenamiento local en IndexedDB, con esquema versionado.
//
// Para cambiar el esquema en una versión futura:
//   1. Sube DB_VERSION en 1.
//   2. Agrega MIGRATIONS[nuevaVersión] con los cambios (crear almacenes,
//      índices o transformar datos). Nunca borres ni edites migraciones antiguas:
//      un teléfono con la versión 1 ejecutará 2, 3, ... en orden.

const DB_NAME = 'ingles-diario';
export const DB_VERSION = 1;

export const STORES = ['meta', 'settings', 'cards', 'reviews', 'sessions', 'units', 'tests'];

const MIGRATIONS = {
  1(db) {
    db.createObjectStore('meta'); // clave → valor (ej. activeTest)
    db.createObjectStore('settings'); // clave → valor
    db.createObjectStore('cards', { keyPath: 'id' }); // estado de repetición espaciada
    const reviews = db.createObjectStore('reviews', { keyPath: 'id', autoIncrement: true });
    reviews.createIndex('byCard', 'cardId');
    reviews.createIndex('byDay', 'day');
    db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
    db.createObjectStore('units', { keyPath: 'id' });
    db.createObjectStore('tests', { keyPath: 'id' });
  },
};

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      for (let v = e.oldVersion + 1; v <= DB_VERSION; v++) MIGRATIONS[v](db, req.transaction);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Si otra pestaña con una versión nueva necesita actualizar, cerramos.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('La base de datos está bloqueada por otra pestaña abierta.'));
  });
  return dbPromise;
}

function run(store, mode, fn) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const result = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const get = (store, key) => run(store, 'readonly', (s) => s.get(key));
export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
export const put = (store, value, key) => run(store, 'readwrite', (s) => (key === undefined ? s.put(value) : s.put(value, key)));
export const del = (store, key) => run(store, 'readwrite', (s) => s.delete(key));

export async function clearAll() {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    for (const s of STORES) tx.objectStore(s).clear();
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

// Lee todo para el respaldo: almacén → [{ key, value }].
export async function dumpAll() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readonly');
    const reqs = STORES.map((s) => [s, tx.objectStore(s).getAllKeys(), tx.objectStore(s).getAll()]);
    tx.oncomplete = () => resolve(Object.fromEntries(reqs.map(([s, keys, values]) => [s, keys.result.map((key, i) => ({ key, value: values.result[i] }))])));
    tx.onerror = () => reject(tx.error);
  });
}

// Reemplaza todo por el respaldo en una sola operación: si algo falla, no cambia nada.
export async function restoreAll(stores) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
    try {
      for (const name of STORES) {
        const store = tx.objectStore(name);
        store.clear();
        for (const { key, value } of stores[name]) store.keyPath ? store.put(value) : store.put(value, key);
      }
    } catch (e) {
      tx.abort();
      reject(e);
    }
  });
}

// Pide al navegador que no borre los datos si falta espacio (Safari 17+).
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* no disponible: sin problema */
  }
}

export const DEFAULT_SETTINGS = {
  rate: 'normal', // 'normal' | 'slow'
  duration: 8, // minutos por sesión: 5 | 8 | 15
  work: 30, // % de lecciones de trabajo: 15 | 30 | 50 | 70
};

export async function loadSettings() {
  const saved = (await get('settings', 'app')) || {};
  return { ...DEFAULT_SETTINGS, ...saved };
}

export const saveSettings = (settings) => put('settings', settings, 'app');
