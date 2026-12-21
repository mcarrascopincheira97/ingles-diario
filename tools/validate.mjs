// Validador de contenido. Uso:  node tools/validate.mjs
// Sin dependencias. Sale con código 1 si encuentra errores.
//
// Revisa: esquema de los JSON, IDs únicos, respuesta correcta entre las opciones,
// opciones repetidas, preguntas duplicadas, textos de lectura, distribución por
// nivel/habilidad/tema, autoevaluación y que el service worker precargue todos
// los archivos de la app.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize } from '../js/core/normalize.js';
import { audioSpec } from './audio-spec.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const SKILLS = ['vocabulary', 'grammar', 'reading', 'listening'];
const TOPICS = ['general', 'work'];
const MIN_PER_LEVEL = 30;
const MIN_PER_SKILL_LEVEL = 6;

const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

function readJson(rel) {
  try {
    return JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
  } catch (e) {
    err(rel, `no se puede leer o no es JSON válido (${e.message})`);
    return null;
  }
}

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;

// ---------- Banco del test de nivel ----------
const manifest = readJson('content/manifest.json');
const allIds = new Map();
const items = [];
const passages = new Map();

function registerId(id, where) {
  if (allIds.has(id)) err(where, `ID repetido "${id}" (también en ${allIds.get(id)})`);
  else allIds.set(id, where);
}

for (const file of manifest?.placement ?? []) {
  const rel = `content/${file}`;
  const data = readJson(rel);
  if (!data) continue;
  if (!LEVELS.includes(data.level)) err(rel, `nivel de archivo inválido "${data.level}"`);
  for (const p of data.passages ?? []) {
    const where = `${rel} › ${p.id}`;
    if (!isStr(p.id)) err(rel, 'texto de lectura sin id');
    if (!isStr(p.text)) err(where, 'texto vacío');
    if (!TOPICS.includes(p.topic)) err(where, `tema inválido "${p.topic}"`);
    registerId(p.id, rel);
    passages.set(p.id, { ...p, file: rel, questions: 0 });
  }
  for (const it of data.items ?? []) {
    const where = `${rel} › ${it.id ?? '(sin id)'}`;
    if (!isStr(it.id)) err(where, 'falta id');
    else registerId(it.id, rel);
    if (it.level !== data.level) err(where, `nivel "${it.level}" distinto al del archivo (${data.level})`);
    if (!SKILLS.includes(it.skill)) err(where, `habilidad inválida "${it.skill}"`);
    if (!TOPICS.includes(it.topic)) err(where, `tema inválido "${it.topic}"`);
    if (it.type !== 'mcq') err(where, `tipo no soportado en el test de nivel "${it.type}"`);
    if (!isStr(it.prompt)) err(where, 'falta prompt');
    if (!isStr(it.explanation)) err(where, 'falta explicación en español');
    if (!isStr(it.focus)) err(where, 'falta focus (tema a reforzar)');
    if (!Array.isArray(it.options) || it.options.length < 3 || it.options.length > 5) {
      err(where, 'debe tener entre 3 y 5 opciones');
    } else {
      if (!it.options.every(isStr)) err(where, 'hay opciones vacías');
      if (!it.options.includes(it.answer)) err(where, `la respuesta "${it.answer}" no está entre las opciones`);
      const normOpts = it.options.map(normalize);
      if (new Set(normOpts).size !== normOpts.length) err(where, 'hay opciones repetidas');
    }
    if (it.skill === 'listening') {
      const ok = isStr(it.audio) || (Array.isArray(it.audio) && it.audio.length > 0 && it.audio.every(isStr));
      if (!ok) err(where, 'ítem de escucha sin audio');
    } else if (it.audio !== undefined) {
      err(where, 'solo los ítems de escucha llevan audio');
    }
    if (it.skill === 'reading') {
      if (!passages.has(it.passageId)) err(where, `texto de lectura "${it.passageId}" no existe`);
      else passages.get(it.passageId).questions++;
    } else if (it.passageId !== undefined) {
      err(where, 'solo los ítems de lectura llevan passageId');
    }
    items.push({ ...it, file: rel });
  }
}

for (const p of passages.values()) {
  if (p.questions < 1 || p.questions > 2) err(`${p.file} › ${p.id}`, `debe tener 1 o 2 preguntas (tiene ${p.questions})`);
}

// Duplicados: misma pregunta con mismo contexto
const seen = new Map();
for (const it of items) {
  const ctx = it.passageId ?? (Array.isArray(it.audio) ? it.audio.join(' ') : it.audio ?? '');
  const key = normalize(`${ctx} | ${it.prompt}`);
  if (seen.has(key)) err(it.id, `pregunta duplicada de ${seen.get(key)}`);
  else seen.set(key, it.id);
}
const seenPassages = new Map();
for (const p of passages.values()) {
  const key = normalize(p.text);
  if (seenPassages.has(key)) err(p.id, `texto duplicado de ${seenPassages.get(key)}`);
  else seenPassages.set(key, p.id);
}

// Posición de la respuesta correcta (para detectar sesgos al escribir contenido).
// La app baraja las opciones al mostrarlas, así que es solo informativo.
const answerPos = [0, 0, 0, 0, 0];
for (const it of items) if (Array.isArray(it.options)) answerPos[it.options.indexOf(it.answer)]++;

// Distribución
const table = {};
for (const L of LEVELS) table[L] = { total: 0, work: 0, ...Object.fromEntries(SKILLS.map((s) => [s, 0])) };
for (const it of items) {
  const row = table[it.level];
  if (!row) continue;
  row.total++;
  row[it.skill]++;
  if (it.topic === 'work') row.work++;
}
for (const L of LEVELS) {
  if (table[L].total < MIN_PER_LEVEL) err(`nivel ${L}`, `tiene ${table[L].total} ítems (mínimo ${MIN_PER_LEVEL})`);
  for (const s of SKILLS) {
    if (table[L][s] < MIN_PER_SKILL_LEVEL) warn(`nivel ${L}`, `solo ${table[L][s]} ítems de ${s}`);
  }
}
if (items.length < 150) err('banco', `tiene ${items.length} ítems (mínimo 150)`);

// ---------- Autoevaluación ----------
const sa = readJson(`content/${manifest?.selfassess ?? 'selfassess.json'}`);
for (const skill of ['speaking', 'writing']) {
  const s = sa?.[skill];
  if (!s || !isStr(s.title)) {
    err('selfassess', `falta la sección ${skill}`);
    continue;
  }
  for (const L of LEVELS) {
    const list = s.levels?.[L];
    if (!Array.isArray(list) || list.length !== 3 || !list.every(isStr)) {
      err('selfassess', `${skill}.${L} debe tener exactamente 3 descriptores`);
    }
  }
}

// ---------- Precarga del service worker ----------
const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const listMatch = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
if (!listMatch) {
  err('sw.js', 'no se encontró la lista ASSETS');
} else {
  const assets = new Set([...listMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  for (const a of assets) {
    if (a === './') continue;
    if (!existsSync(join(ROOT, a))) err('sw.js', `precarga un archivo que no existe: ${a}`);
  }
  const mustCache = [];
  const walk = (dir) => {
    for (const name of readdirSync(join(ROOT, dir))) {
      const rel = `${dir}/${name}`;
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
      else if (!name.endsWith('.md')) mustCache.push(rel);
    }
  };
  ['js', 'content', 'icons'].forEach(walk);
  mustCache.push('index.html', 'app.css', 'manifest.webmanifest');
  for (const f of mustCache) if (!assets.has(f)) err('sw.js', `falta precargar ${f.split(sep).join('/')}`);
}

// ---------- Audios pregrabados ----------
const audioIndex = readJson('audio/index.json') ?? {};
const spec = audioSpec();
for (const a of spec) {
  if (audioIndex[a.id] !== a.file) err(`audio › ${a.id}`, 'falta o quedó desactualizado (ejecuta tools/make-audio.mjs)');
  else if (!existsSync(join(ROOT, 'audio', a.file)) || statSync(join(ROOT, 'audio', a.file)).size < 5000) err(`audio › ${a.id}`, 'el archivo no existe o está vacío');
}
if (Object.keys(audioIndex).length !== spec.length) err('audio/index.json', 'tiene audios que sobran');

// ---------- Informe ----------
const pad = (s, n) => String(s).padEnd(n);
console.log('\nDistribución del banco del test de nivel');
console.log(pad('Nivel', 7) + pad('Total', 7) + pad('Vocab', 7) + pad('Gram', 7) + pad('Lect', 7) + pad('Escu', 7) + 'Trabajo');
for (const L of LEVELS) {
  const r = table[L];
  console.log(
    pad(L, 7) + pad(r.total, 7) + pad(r.vocabulary, 7) + pad(r.grammar, 7) + pad(r.reading, 7) + pad(r.listening, 7) +
      `${r.work} (${Math.round((r.work / Math.max(r.total, 1)) * 100)}%)`,
  );
}
console.log(`Total: ${items.length} ítems, ${passages.size} textos de lectura, ${spec.length} audios.`);
console.log(`Posición de la respuesta correcta en el JSON (1.ª a 4.ª): ${answerPos.slice(0, 4).join(' / ')} (la app baraja las opciones).`);

if (warnings.length) {
  console.log(`\nAdvertencias (${warnings.length}):`);
  warnings.forEach((w) => console.log('  ! ' + w));
}
if (errors.length) {
  console.log(`\nErrores (${errors.length}):`);
  errors.forEach((e) => console.log('  ✗ ' + e));
  process.exit(1);
}
console.log('\n✓ Contenido válido: sin errores.');
