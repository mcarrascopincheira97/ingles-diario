// Qué audios necesita la app. Lo usan el generador (make-audio.mjs) y el validador.
// El nombre de cada archivo incluye una huella del texto, la voz y la velocidad:
// si cambias una frase, el validador avisa que hay que generar su audio de nuevo.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const VOICES = ['af_heart', 'am_michael']; // principal y segunda voz de los diálogos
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
  return list.map((a) => {
    const hash = createHash('sha256').update(JSON.stringify([a.lines, VOICES, a.speed])).digest('hex').slice(0, 8);
    return { ...a, file: `${a.id}.${hash}.mp3` };
  });
}
