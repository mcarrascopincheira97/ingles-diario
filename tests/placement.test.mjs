import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPlacement, currentItem, submitAnswer, isStable, RULES } from '../js/core/placement.js';
import { LEVELS } from '../js/core/constants.js';

// Banco real de la app.
const root = new URL('../content/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
const bank = { items: [], passages: [] };
for (const f of manifest.placement) {
  const d = JSON.parse(readFileSync(new URL(f, root), 'utf8'));
  bank.items.push(...d.items);
  bank.passages.push(...d.passages);
}

// Responde según una regla: answerFn(item) => true/false.
function run(answerFn, opts = {}) {
  const st = createPlacement(bank, { seed: 42, ...opts });
  let guard = 0;
  for (let it = currentItem(st, bank); it; it = currentItem(st, bank)) {
    submitAnswer(st, bank, { correct: answerFn(it, st), ms: opts.ms ?? 10000 });
    if (++guard > 100) throw new Error('bucle infinito');
  }
  return st;
}

// Alumno simulado: acierta con alta probabilidad bajo su nivel y baja sobre él.
function learner(trueIdx, seed = 1) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  return (item) => {
    const d = LEVELS.indexOf(item.level) - trueIdx;
    const p = d <= 0 ? 0.92 : d === 1 ? 0.35 : 0.15;
    return rand() < p;
  };
}

test('empieza en A2 con bloques de 5 ítems', () => {
  const st = createPlacement(bank, { seed: 1 });
  const first = currentItem(st, bank);
  assert.equal(first.level, 'A2');
  assert.equal(st.queue.length, RULES.blockSize);
});

test('sube un nivel con 4 o más aciertos en el bloque', () => {
  const st = createPlacement(bank, { seed: 3 });
  for (let i = 0; i < 5; i++) {
    currentItem(st, bank);
    submitAnswer(st, bank, { correct: i !== 0 });
  }
  assert.equal(LEVELS[st.levelIdx], 'B1');
});

test('se queda con 3 aciertos y baja con 2 o menos', () => {
  const st = createPlacement(bank, { seed: 3 });
  for (let i = 0; i < 5; i++) {
    currentItem(st, bank);
    submitAnswer(st, bank, { correct: i < 3 });
  }
  assert.equal(LEVELS[st.levelIdx], 'A2');
  for (let i = 0; i < 5; i++) {
    currentItem(st, bank);
    submitAnswer(st, bank, { correct: i < 2 });
  }
  assert.equal(LEVELS[st.levelIdx], 'A1');
});

test('"No lo sé" cuenta como error aunque se marque correcto', () => {
  const st = createPlacement(bank, { seed: 5 });
  currentItem(st, bank);
  submitAnswer(st, bank, { correct: true, dontKnow: true });
  assert.equal(st.results[0].correct, false);
  assert.equal(st.results[0].dontKnow, true);
});

test('nunca supera 40 ítems', () => {
  // Aprueba A2 y luego saca 3/5 en cada bloque de B1: nunca se estabiliza.
  let n = 0;
  const st = run((it) => (it.level === 'A2' ? true : n++ % 5 < 3));
  assert.equal(st.results.length, RULES.maxItems);
  assert.equal(st.reason, 'limite-items');
});

test('si un nivel se queda sin ítems, termina con motivo "banco"', () => {
  let n = 0;
  const st = run(() => n++ % 5 < 3); // 3/5 eterno en A2 (35 ítems)
  assert.equal(st.reason, 'banco');
  assert.equal(st.results.length, 35);
});

test('se detiene a los 15 minutos de tiempo activo', () => {
  let n = 0;
  const st = run(() => n++ % 5 < 3, { ms: 60000 });
  assert.equal(st.reason, 'limite-tiempo');
  assert.equal(st.results.length, 15);
});

test('un ítem lento cuenta como máximo 2 minutos', () => {
  const st = createPlacement(bank, { seed: 1 });
  currentItem(st, bank);
  submitAnswer(st, bank, { correct: true, ms: 30 * 60 * 1000 });
  assert.equal(st.activeMs, RULES.itemMsCap);
  assert.equal(st.finished, false);
});

test('todo correcto: llega a C1 y se detiene por estabilidad', () => {
  const st = run(() => true);
  assert.equal(st.reason, 'estable');
  assert.equal(LEVELS[st.levelIdx], 'C1');
  assert.ok(st.results.length >= RULES.minItems);
});

test('todo incorrecto: baja a A1 y se detiene', () => {
  const st = run(() => false);
  assert.equal(st.reason, 'estable');
  assert.equal(LEVELS[st.levelIdx], 'A1');
});

test('no repite ítems dentro del mismo test', () => {
  const st = run(learner(2));
  assert.equal(new Set(st.usedIds).size, st.usedIds.length);
});

test('las preguntas de un mismo texto de lectura van juntas', () => {
  const st = run(learner(3));
  const ids = st.usedIds;
  const byId = new Map(bank.items.map((i) => [i.id, i]));
  for (let i = 0; i < ids.length; i++) {
    const it = byId.get(ids[i]);
    if (!it.passageId) continue;
    const siblings = bank.items.filter((x) => x.passageId === it.passageId).map((x) => x.id);
    const positions = siblings.map((s) => ids.indexOf(s)).filter((p) => p >= 0);
    const span = Math.max(...positions) - Math.min(...positions);
    assert.ok(span < siblings.length, `${it.passageId} quedó separado`);
  }
});

test('excluye los ítems del test anterior cuando hay suficientes', () => {
  const first = run(learner(2, 7));
  const second = run(learner(2, 7), { excludeIds: first.usedIds, seed: 99 });
  const overlap = second.usedIds.filter((id) => first.usedIds.includes(id));
  assert.equal(overlap.length, 0);
});

test('el estado se puede guardar como JSON y retomar', () => {
  const st = createPlacement(bank, { seed: 11 });
  for (let i = 0; i < 7; i++) {
    currentItem(st, bank);
    submitAnswer(st, bank, { correct: i % 2 === 0 });
  }
  const copy = JSON.parse(JSON.stringify(st));
  const a = currentItem(st, bank);
  const b = currentItem(copy, bank);
  assert.equal(a.id, b.id);
});

test('isStable exige nivel aprobado y el siguiente reprobado', () => {
  const mk = (level, n, ok) => Array.from({ length: n }, (_, i) => ({ level, correct: i < ok }));
  assert.equal(isStable([...mk('B1', 10, 8), ...mk('B2', 5, 2)]), true);
  assert.equal(isStable([...mk('B1', 10, 8), ...mk('B2', 5, 3)]), false);
  assert.equal(isStable([...mk('B1', 5, 5), ...mk('B2', 5, 1)]), false); // pocos ítems en B1
  assert.equal(isStable(mk('C1', 10, 8)), true);
  assert.equal(isStable(mk('A1', 10, 3)), true);
});

test('alumnos simulados: el test converge a su nivel real (± 0)', async () => {
  const { estimateLevel } = await import('../js/core/level.js');
  for (let trueIdx = 0; trueIdx < LEVELS.length; trueIdx++) {
    let hits = 0;
    const runs = 30;
    for (let k = 0; k < runs; k++) {
      const st = run(learner(trueIdx, 100 + k), { seed: 500 + k });
      if (estimateLevel(st.results).levelIdx === trueIdx) hits++;
    }
    assert.ok(hits / runs >= 0.7, `${LEVELS[trueIdx]}: acierta ${hits}/${runs}`);
  }
});
