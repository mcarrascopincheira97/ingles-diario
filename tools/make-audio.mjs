// Genera los audios (inglés y español) con Kokoro (voz de código abierto, licencia Apache 2.0).
// Se ejecuta en el computador, no en el teléfono. Solo genera los que faltan.
//
// Uso:  node tools/make-audio.mjs <carpeta-kokoro> [parte/total]
// Con parte/total (1/3, 2/3, 3/3) se puede repartir el trabajo entre varios procesos.
// Esa carpeta debe tener instalados kokoro-js y @breezystack/lamejs, y el modelo en
// models/onnx-community/Kokoro-82M-v1.0-ONNX/ (config, tokenizer y onnx/model.onnx).
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { audioSpec, ROOT, SPANISH_VOICE, VOICES } from './audio-spec.mjs';

const dir = process.argv[2];
if (!dir) {
  console.error('Uso: node tools/make-audio.mjs <carpeta-kokoro>');
  process.exit(1);
}
const OUT = join(ROOT, 'audio');
mkdirSync(OUT, { recursive: true });
const spec = audioSpec();
const [part, total] = (process.argv[3] ?? '1/1').split('/').map(Number);
const missing = spec.filter((a, i) => i % total === part - 1 && !existsSync(join(OUT, a.file)));

// Recorta los silencios de los bordes (deja 60 ms) e iguala el volumen.
function clean(x, sr) {
  const w = Math.round(sr * 0.01);
  const pad = Math.round(sr * 0.06);
  const loud = (i) => {
    let s = 0;
    for (let k = i; k < i + w && k < x.length; k++) s += x[k] * x[k];
    return Math.sqrt(s / w) > 0.006;
  };
  let a = 0;
  let b = x.length;
  while (a < x.length && !loud(a)) a += w;
  while (b > a && !loud(Math.max(0, b - w))) b -= w;
  const y = x.slice(Math.max(0, a - pad), Math.min(x.length, b + pad));
  let peak = 0;
  let sq = 0;
  for (const v of y) {
    peak = Math.max(peak, Math.abs(v));
    sq += v * v;
  }
  const gain = Math.min(0.09 / Math.sqrt(sq / y.length), 0.95 / peak);
  return y.map((v) => v * gain);
}

if (missing.length) {
  const require = createRequire(join(resolve(dir), 'package.json'));
  const { env } = require('@huggingface/transformers');
  const { KokoroTTS } = require('kokoro-js');
  const lame = await import(pathToFileURL(join(resolve(dir), 'node_modules/@breezystack/lamejs/dist/lamejs.js')));
  env.allowRemoteModels = false;
  env.localModelPath = join(resolve(dir), 'models');
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });

  for (const a of missing) {
    const parts = [];
    let sr = 24000;
    for (const [i, line] of a.lines.entries()) {
      const r = a.phonemes
        ? await tts.generate_from_ids(tts.tokenizer(a.phonemes, { truncation: true }).input_ids, { voice: SPANISH_VOICE, speed: a.speed })
        : await tts.generate(line, { voice: VOICES[i % 2], speed: a.speed });
      sr = r.sampling_rate;
      parts.push(new Float32Array(Math.round(sr * (i ? 0.4 : 0.15))), clean(r.audio, sr));
    }
    parts.push(new Float32Array(Math.round(sr * 0.2)));
    const pcm = Int16Array.from(parts.flatMap((p) => Array.from(p)), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
    const enc = new lame.Mp3Encoder(1, sr, 64);
    const out = [];
    for (let i = 0; i < pcm.length; i += 1152) out.push(Buffer.from(enc.encodeBuffer(pcm.subarray(i, i + 1152))));
    out.push(Buffer.from(enc.flush()));
    writeFileSync(join(OUT, a.file), Buffer.concat(out));
    const sec = pcm.length / sr;
    const words = a.lines.join(' ').split(/\s+/).length;
    console.log(a.file, `${sec.toFixed(1)} s`, `${Math.round((words / sec) * 60)} ppm`);
  }
}

// Índice que usan la app y el service worker; se borran los audios que ya no se usan.
const files = Object.fromEntries(spec.map((a) => [a.id, a.file]));
writeFileSync(join(OUT, 'index.json'), JSON.stringify(files, null, 2) + '\n');
const keep = new Set(Object.values(files));
for (const f of readdirSync(OUT)) if (f.endsWith('.mp3') && !keep.has(f)) rmSync(join(OUT, f), { force: true });
console.log(`Listo: ${spec.length} audios (${missing.length} nuevos).`);
