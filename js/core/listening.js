// Modo escucha: inglés → pausa → español → inglés. Lógica pura.
//
// Toda la práctica se arma como UN solo audio. En iOS cada play() necesita un toque;
// con un audio único basta el primero, y las pausas no dependen de temporizadores.
// Se puede unir así porque todos los MP3 son iguales por dentro: 24 kHz, mono y
// 64 kbps constantes, en cuadros de 192 bytes que duran 24 ms.
import { shuffle } from './rng.js';
import { lessonsByUnit } from './route.js';

export const FRAME_BYTES = 192;
export const FRAME_SECONDS = 0.024;
const MIN_POOL = 40; // menos frases que esto cansaría por repetición

// Cuadro MP3 mudo: el mismo encabezado de los audios y el resto en cero.
export function silence(seconds) {
  const out = new Uint8Array(Math.round(seconds / FRAME_SECONDS) * FRAME_BYTES);
  for (let i = 0; i < out.length; i += FRAME_BYTES) out.set([0xff, 0xf3, 0x84, 0xc4], i);
  return out;
}

const seconds = (bytes) => (bytes / FRAME_BYTES) * FRAME_SECONDS;

// Primero lo que ya estudiaste; si es poco, se completa con lo que sigue en la ruta.
export function listeningPool({ index, states, cards, work }) {
  const known = new Set(cards.map((c) => c.id));
  const seen = [];
  const next = [];
  const route = lessonsByUnit({ units: index.units, states, work });
  for (const u of index.units) {
    const st = states.get(u.id);
    const part = st?.status === 'passed' ? Infinity : st?.part ?? 0;
    route.get(u.id).forEach((l, i) => {
      for (const w of l.words) (known.has(w.id) ? seen : next).push({ id: w.id, en: w.example.en.replace(/[{}]/g, ''), es: w.example.es });
      for (const s of l.speak) (part >= (i + 1) * 2 ? seen : next).push({ id: s.id, en: s.en, es: s.es });
    });
  }
  return [...seen, ...next.slice(0, Math.max(0, MIN_POOL - seen.length))];
}

// Orden al azar por vueltas: nada se repite hasta haber escuchado todo.
export function* playlist(pool, seed) {
  const rng = { rng: seed >>> 0 };
  let last = null;
  while (pool.length) {
    const round = shuffle(rng, pool);
    if (round.length > 1 && round[0].id === last) round.push(round.shift());
    yield* round;
    last = round.at(-1).id;
  }
}

// sounds: id → bytes del audio (inglés en `id`, español en `id-es`).
// Devuelve las partes del audio, su duración y en qué momento empieza cada texto.
export function buildTrack({ pool, sounds, minutes, seed }) {
  const usable = pool.filter((p) => sounds.has(p.id) && sounds.has(`${p.id}-es`));
  const parts = [];
  const marks = []; // { t, item, stage: 'en' | 'es' | 'again' }
  let t = 0;
  const add = (bytes) => {
    parts.push(bytes);
    t += seconds(bytes.length);
  };
  for (const item of playlist(usable, seed)) {
    if (t >= minutes * 60) break;
    const en = sounds.get(item.id);
    marks.push({ t, item, stage: 'en' });
    add(en);
    add(silence(1.5 + seconds(en.length))); // tiempo para pensar el significado
    marks.push({ t, item, stage: 'es' });
    add(sounds.get(`${item.id}-es`));
    add(silence(0.6));
    marks.push({ t, item, stage: 'again' });
    add(en);
    add(silence(1.5));
  }
  return { parts, marks, duration: t };
}

export function markAt(marks, time) {
  let found = marks[0];
  for (const m of marks) {
    if (m.t > time + 0.05) break;
    found = m;
  }
  return found;
}
