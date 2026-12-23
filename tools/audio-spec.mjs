// Qué audios necesita la app. Lo usan el generador (make-audio.mjs) y el validador.
// El nombre de cada archivo incluye una huella del texto, la voz y la velocidad:
// si cambias una frase, el validador avisa que hay que generar su audio de nuevo.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { spanishPhonemes } from './spanish-phonemes.mjs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const VOICES = ['af_heart', 'am_michael']; // principal y segunda voz de los diálogos
export const SPANISH_VOICE = 'ef_dora'; // traducciones del modo escucha
// Los niveles iniciales hablan más lento; C1 va a velocidad natural.
const SPEED = { A1: 0.72, A2: 0.77, B1: 0.86, B2: 0.92, C1: 1 };
// Escritura especial para que la voz pronuncie bien algunos nombres (no se ve en la app).
const SAY = { Valparaíso: 'Valpariso', Concepción: 'Consepsyone' };
const say = (line) => Object.entries(SAY).reduce((s, [name, spelling]) => s.replaceAll(name, spelling), line);

export function audioSpec() {
  const read = (rel) => JSON.parse(readFileSync(join(ROOT, 'content', rel), 'utf8'));
  const manifest = read('manifest.json');
  const list = [{ id: 'sample', lines: [manifest.voiceSample], speed: 0.92 }];
  for (const file of manifest.placement) {
    for (const it of read(file).items) {
      if (it.audio) list.push({ id: it.id, lines: [].concat(it.audio).map(say), speed: SPEED[it.level] });
    }
  }
  // Lecciones: frase de ejemplo de cada palabra, escucha, frases para repetir y dictados.
  for (const file of manifest.units) {
    const u = read(file);
    const add = (id, text) => list.push({ id, lines: [].concat(text).map(say), speed: SPEED[u.level] });
    const addSpanish = (id, text) => list.push({ id: `${id}-es`, lines: [text], phonemes: spanishPhonemes(text), speed: 0.95 });
    const lessons = u.lessons.flatMap((l) => (l.alt ? [l, l.alt] : [l]));
    for (const l of lessons) {
      for (const w of l.words) {
        if (typeof w === 'string') continue; // palabra reutilizada de la original
        add(w.id, w.example.en.replace(/[{}]/g, ''));
        addSpanish(w.id, w.example.es);
      }
      add(l.listening.id, l.listening.audio);
      for (const x of l.speak) {
        add(x.id, x.en);
        addSpanish(x.id, x.es);
      }
    }
    for (const e of [...lessons.flatMap((l) => l.quiz), ...u.control]) if (e.type === 'dictation') add(e.id, e.audio);
  }
  return list.map((a) => {
    const hash = createHash('sha256').update(JSON.stringify(a.phonemes ? [a.phonemes, SPANISH_VOICE, a.speed] : [a.lines, VOICES, a.speed])).digest('hex').slice(0, 8);
    return { ...a, file: `${a.id}.${hash}.mp3` };
  });
}
