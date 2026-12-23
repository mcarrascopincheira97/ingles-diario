import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexUnits, planSession, finishSession, recentAccuracy, currentUnit, cardAfter } from '../js/core/session.js';
import { check, wordExercise, tokensOf, authored } from '../js/core/exercise.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../content/${p}`, import.meta.url), 'utf8'));
const index = indexUnits(read('manifest.json').units.map(read));
const start = () => ({ index, states: new Map(), cards: [], sessions: [], today: 100, duration: 8, seed: 1 });
const count = (plan, f) => plan.steps.filter(f).length;

// Simula una sesión completa con cierta probabilidad de acertar.
function play(w, p) {
  const plan = planSession(w);
  const results = [];
  for (const s of plan.steps) {
    if (s.k !== 'ex') continue;
    const correct = w.rand() < p;
    results.push({ id: s.ex.id, src: s.src, focus: s.ex.focus, correct });
    const cards = new Map(w.cards.map((c) => [c.id, c]));
    const upd = cardAfter({ step: s, answer: { correct, ms: 12000 }, cards, index, today: w.today });
    if (upd) w.cards = [...cards.set(upd.card.id, upd.card).values()];
  }
  const unit = currentUnit(index.units, w.states);
  const { summary, state } = finishSession({ plan, results, state: unit && w.states.get(unit.id), unit });
  if (state) w.states.set(state.id, state);
  w.sessions.push(summary);
  return { plan, summary };
}
function world(extra) {
  let s = 7;
  return { ...start(), rand: () => ((s = (s * 16807) % 2147483647) / 2147483647), ...extra };
}

test('primera sesión de 8 min: 5 palabras, gramática, escucha, hablar y 5 preguntas', () => {
  const p = planSession(start());
  assert.equal(p.kind, 'daily');
  assert.equal(count(p, (s) => s.k === 'word'), 5);
  assert.equal(count(p, (s) => s.k === 'tip'), 1);
  assert.equal(count(p, (s) => s.src === 'listening'), 1);
  assert.equal(count(p, (s) => s.k === 'speak'), 3);
  assert.equal(count(p, (s) => s.src === 'quiz'), 5);
});
test('las sesiones de 5 min siempre traen escucha, hablar y 3 preguntas', () => {
  const w = world({ duration: 5 });
  for (let i = 0; i < 2; i++) {
    const { plan } = play(w, 0.8);
    assert.equal(plan.parts, 1);
    assert.equal(count(plan, (s) => s.src === 'listening'), 1);
    assert.ok(count(plan, (s) => s.k === 'speak') >= 1);
    assert.equal(count(plan, (s) => s.src === 'quiz'), 3);
  }
});
test('nunca más de 8 palabras nuevas por día ni más de 5 preguntas de quiz', () => {
  const w = world({ duration: 15 });
  for (let i = 0; i < 6; i++) {
    const { plan } = play(w, 1);
    assert.ok(count(plan, (s) => s.src === 'quiz') <= 5);
  }
  assert.ok(w.cards.filter((c) => index.words.has(c.id)).length <= 8);
});
test('varias sesiones el mismo día: ninguna queda vacía y la práctica extra no mueve los repasos', () => {
  const w = world({ duration: 15 });
  let extra = 0;
  for (let i = 0; i < 6; i++) {
    const before = JSON.stringify(w.cards);
    const { plan, summary } = play(w, 0.8);
    assert.ok(plan.steps.length >= 5 && summary.total >= 5, `sesión ${i + 1}: ${plan.steps.length} pasos`);
    if (!plan.steps.every((x) => x.src === 'extra')) continue;
    extra++;
    assert.equal(JSON.stringify(w.cards), before);
  }
  assert.ok(extra > 0);
  // También con todas las unidades aprobadas y los repasos del día hechos.
  const states = new Map(index.units.map((u) => [u.id, { id: u.id, part: 10, status: 'passed' }]));
  assert.ok(planSession({ ...w, states }).steps.length >= 5);
});
test('adaptación: sobre 90% avanza más, bajo 60% avanza menos', () => {
  const hist = (correct) => [{ day: 99, total: 20, correct }];
  assert.equal(planSession({ ...start(), sessions: hist(20) }).parts, 3);
  assert.equal(planSession({ ...start(), sessions: hist(15) }).parts, 2);
  assert.equal(planSession({ ...start(), sessions: hist(10) }).parts, 1);
  assert.equal(recentAccuracy([{ total: 5, correct: 5 }]), null);
});
test('tras 4 días sin practicar: sesión corta de regreso, sin contenido nuevo', () => {
  const w = world();
  play(w, 0.8);
  play(Object.assign(w, { today: 101 }), 0.8);
  w.today = 105;
  const p = planSession(w);
  assert.equal(p.kind, 'return');
  assert.ok(p.steps.length > 0 && p.steps.length <= 8);
  assert.equal(count(p, (s) => s.k === 'word'), 0);
  play(w, 1);
  w.today = 106;
  assert.equal(planSession(w).kind, 'daily');
});
test('control: aprobar pasa de unidad; reprobar da refuerzo y otro intento', () => {
  const u = index.units[0];
  const w = world({ states: new Map([[u.id, { id: u.id, part: 10, status: 'active', reinforce: null, attempts: 0 }]]) });
  assert.equal(planSession(w).steps.length, 12);
  assert.equal(play(w, 0).summary.passed, false);
  const r = planSession(w);
  assert.equal(r.kind, 'reinforce');
  assert.ok(r.steps.length > 5);
  play(w, 1);
  assert.equal(planSession(w).kind, 'control');
  assert.equal(play(w, 1).summary.passed, true);
  assert.equal(currentUnit(index.units, w.states).id, index.units[1].id);
});
for (const [duration, p] of [[5, 0.75], [8, 0.8], [8, 0.95], [15, 0.7], [8, 0.4]]) {
  test(`60 días seguidos (${duration} min, ${p * 100}% de acierto): nunca queda vacía ni se traba`, () => {
    const w = world({ duration });
    let longest = 0;
    for (let d = 0; d < 60; d++) {
      w.today = 100 + d;
      const { plan } = play(w, p);
      assert.ok(plan.steps.length > 0, `día ${d} (${plan.kind}) vacío`);
      longest = Math.max(longest, plan.steps.length);
    }
    assert.ok(longest <= 60, `sesión de ${longest} pasos`);
    if (p >= 0.75 && duration >= 8) assert.ok([...w.states.values()].some((s) => s.status === 'passed'));
  });
}
test('corrección: variantes, tipeo y orden', () => {
  const word = index.words.get('b2-u1-l1-w3');
  const pool = [...index.words.values()].filter((x) => x.unit === 'b2-u1');
  const c = wordExercise(word, pool, 'cloze', { rng: 1 });
  assert.deepEqual(check(c, 'Get used to'), { correct: true, typo: false });
  assert.deepEqual(check(c, 'get usd to'), { correct: true, typo: true });
  assert.equal(check(c, 'get up').correct, false);
  assert.equal(check(c, null).correct, false);
  const o = authored(index.exercises.get('b2-u1-l1-q3'), { rng: 1 });
  assert.equal(check(o, tokensOf(o.answer).join(' ')).correct, true);
  assert.equal(check({ type: 'cloze', accept: ['work'] }, 'works').correct, false);
});
test('todo el contenido: la respuesta publicada se acepta y las palabras generan 4 opciones distintas', () => {
  for (const e of index.exercises.values()) assert.equal(check(authored(e, { rng: 1 }), e.answer ?? e.accept[0]).correct, true, e.id);
  for (const w of index.words.values()) {
    const pool = [...index.words.values()].filter((x) => x.unit === w.unit);
    for (const m of ['choose', 'listen']) {
      const e = wordExercise(w, pool, m, { rng: 3 });
      assert.equal(new Set(e.options).size, 4, w.id);
      assert.ok(e.options.includes(e.answer));
    }
    assert.ok(wordExercise(w, pool, 'cloze', { rng: 3 }).prompt.includes('___'));
  }
});
