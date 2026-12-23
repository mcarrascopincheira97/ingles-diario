import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexUnits, planSession, finishSession, cardAfter } from '../js/core/session.js';
import { lessonsByUnit, levelProgress, currentUnit, WORK_CHOICES } from '../js/core/route.js';
import { listeningPool } from '../js/core/listening.js';
import { streak } from '../js/core/streak.js';
import { check, authored } from '../js/core/exercise.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../content/${p}`, import.meta.url), 'utf8'));
const index = indexUnits(read('manifest.json').units.map(read));
const { units } = index;
const countWork = (map) => [...map.values()].flat().filter((l) => l.topic === 'work').length;

test('racha: cuenta días seguidos y perdona un día perdido', () => {
  assert.deepEqual(streak([], 100), { count: 0, doneToday: false, lastChance: false });
  assert.deepEqual(streak([100], 100), { count: 1, doneToday: true, lastChance: false });
  assert.deepEqual(streak([98, 99, 100], 100), { count: 3, doneToday: true, lastChance: false });
  assert.deepEqual(streak([98, 99], 100), { count: 2, doneToday: false, lastChance: false });
  assert.equal(streak([96, 97, 99, 100], 100).count, 4); // faltó el 98
  assert.equal(streak([94, 96, 98, 100], 100).count, 4);
});
test('racha: con un día perdido queda la última oportunidad; con dos se rompe', () => {
  assert.deepEqual(streak([97, 98], 100), { count: 2, doneToday: false, lastChance: true });
  assert.equal(streak([96, 97], 100).count, 0);
  assert.equal(streak([95, 96, 99, 100], 100).count, 2);
});
test('racha: varias sesiones el mismo día cuentan una vez y el orden no importa', () => {
  assert.equal(streak([100, 99, 100, 98, 99], 100).count, 3);
});

test('la ruta se acerca al porcentaje de trabajo elegido', () => {
  const got = WORK_CHOICES.map((work) => countWork(lessonsByUnit({ units, states: new Map(), work })));
  const total = units.flatMap((u) => u.lessons).length;
  got.forEach((n, i) => assert.ok(Math.abs((n / total) * 100 - WORK_CHOICES[i]) <= 3, `${WORK_CHOICES[i]}%: ${n} de ${total}`));
});
test('una lección empezada no cambia al mover el ajuste', () => {
  // Avance anterior a este ajuste: sin `alts`, se mantienen las originales.
  const states = new Map([['b2-u1', { id: 'b2-u1', part: 7, status: 'active' }]]);
  const u1 = lessonsByUnit({ units, states, work: 70 }).get('b2-u1');
  assert.deepEqual(u1.slice(0, 4).map((l) => l.id), units[0].lessons.slice(0, 4).map((l) => l.id));
  const passed = new Map([['b2-u1', { id: 'b2-u1', part: 10, status: 'passed', alts: ['b2-u1-l4b'] }]]);
  assert.deepEqual(lessonsByUnit({ units, states: passed, work: 15 }).get('b2-u1').map((l) => l.id), ['b2-u1-l1', 'b2-u1-l2', 'b2-u1-l3', 'b2-u1-l4b', 'b2-u1-l5']);
});

// Recorre toda la ruta cambiando el ajuste cada tanto.
for (const pick of [() => 15, () => 30, () => 50, () => 70, (d) => WORK_CHOICES[d % 4]]) {
  test(`ruta completa con trabajo ${pick(0) === pick(1) ? `${pick(0)}%` : 'cambiante'}: cada lección se ve entera y una sola vez`, () => {
    const w = { index, states: new Map(), cards: [], sessions: [], duration: 8, seed: 5 };
    const words = [];
    const tips = [];
    const speak = [];
    for (let d = 0; d < units.length * 20 && currentUnit(units, w.states); d++) {
      const plan = planSession({ ...w, today: 100 + d, work: pick(d), seed: d + 1 });
      const results = [];
      for (const s of plan.steps) {
        if (plan.kind === 'daily' && s.k === 'word') words.push(s.wordId);
        if (plan.kind === 'daily' && s.k === 'tip') tips.push(s.tip.title);
        if (plan.kind === 'daily' && s.k === 'speak') speak.push(s.id);
        if (s.k !== 'ex') continue;
        results.push({ id: s.ex.id, src: s.src, focus: s.ex.focus, correct: true });
        const cards = new Map(w.cards.map((c) => [c.id, c]));
        const upd = cardAfter({ step: s, answer: { correct: true, ms: 9000 }, cards, index, today: 100 + d });
        if (upd) w.cards = [...cards.set(upd.card.id, upd.card).values()];
      }
      const unit = currentUnit(units, w.states);
      const { summary, state } = finishSession({ plan, results, state: w.states.get(unit.id), unit });
      w.states.set(state.id, state);
      w.sessions.push(summary);
    }
    assert.equal(currentUnit(units, w.states), null, 'terminó la ruta');
    const seen = [...lessonsByUnit({ units, states: w.states }).values()].flat();
    assert.equal(tips.length, units.flatMap((u) => u.lessons).length);
    assert.equal(new Set(words).size, words.length, 'ninguna palabra se presentó dos veces');
    assert.deepEqual([...words].sort(), seen.flatMap((l) => l.words.map((x) => x.id)).sort());
    assert.deepEqual([...speak].sort(), seen.flatMap((l) => l.speak.map((x) => x.id)).sort());
    const share = seen.filter((l) => l.topic === 'work').length / seen.length;
    if (pick(0) === 70) assert.ok(share >= 0.65);
    if (pick(0) === 15 && pick(1) === 15) assert.ok(share <= 0.2);
  });
}

test('las alternativas traen todo lo que usa una sesión', () => {
  for (const l of units.flatMap((u) => u.lessons).filter((x) => x.alt)) {
    const { alt } = l;
    assert.ok(alt.tip.title && alt.words.every((w) => w?.example?.en), alt.id);
    assert.notEqual(alt.topic, l.topic);
    for (const q of alt.quiz) assert.equal(check(authored(q, { rng: 1 }), q.answer ?? q.accept[0]).correct, true, q.id);
  }
});
test('el modo escucha usa la versión de la lección que viste', () => {
  const states = new Map([['b2-u1', { id: 'b2-u1', part: 6, status: 'active', alts: ['b2-u1-l3b'] }]]);
  const ids = listeningPool({ index, states, cards: [], work: 30 }).map((p) => p.id);
  assert.ok(ids.includes('b2-u1-l3b-s1') && !ids.includes('b2-u1-l3-s1'));
  assert.equal(new Set(ids).size, ids.length);
});
test('avance al siguiente nivel', () => {
  const at = (rows) => levelProgress({ units, states: new Map(rows.map((r) => [r.id, r])), level: 'B2' });
  assert.deepEqual(at([]), { units: 8, passed: 0, percent: 0 });
  assert.deepEqual(at([{ id: 'b2-u1', part: 10, status: 'passed' }, { id: 'b2-u2', part: 5, status: 'active' }]), { units: 8, passed: 1, percent: 18 });
  assert.equal(at(units.map((u) => ({ id: u.id, part: 10, status: 'passed' }))).percent, 100);
  assert.deepEqual(levelProgress({ units, states: new Map(), level: 'C1' }), { units: 0, passed: 0, percent: 0 });
});
