import test from 'node:test';
import assert from 'node:assert/strict';
import { review, inferGrade, retrievability } from '../js/core/srs.js';

test('primera vez: bien → 4 días; error → mañana; muy fácil no pasa de "bien"', () => {
  assert.equal(review({ id: 'x' }, 3, 100).due, 104);
  assert.equal(review({ id: 'x' }, 1, 100).due, 101);
  assert.equal(review({ id: 'x' }, 4, 100).due, 104);
});
test('los intervalos crecen al acertar y caen al fallar', () => {
  let c = review({ id: 'x' }, 3, 0);
  const seen = [c.interval];
  for (let i = 0; i < 4; i++) seen.push((c = review(c, 3, c.due)).interval);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1], seen.join());
  assert.ok(seen.at(-1) >= 21, seen.join());
  const f = review(c, 1, c.due);
  assert.ok(f.interval < c.interval / 3);
  assert.equal(f.lapses, 1);
});
test('orden de las notas: difícil < bien < fácil, y dificultad acotada', () => {
  const c = review({ id: 'x' }, 3, 0);
  const [h, g, e] = [2, 3, 4].map((n) => review(c, n, 4).S);
  assert.ok(h < g && g < e);
  let d = c;
  for (let i = 1; i < 30; i++) d = review(d, 1, i);
  assert.ok(d.D <= 10 && d.S > 0 && d.due > d.last);
});
test('un repaso atrasado y acertado crece más que uno a tiempo', () => {
  const c = review({ id: 'x' }, 3, 0);
  assert.ok(review(c, 3, 20).S > review(c, 3, 4).S);
});
test('recordar a los S días es 90%', () => {
  assert.ok(Math.abs(retrievability({ S: 10, last: 0 }, 10) - 0.9) < 1e-9);
});
test('nota inferida según acierto y tiempo', () => {
  assert.equal(inferGrade({ correct: false, ms: 1000, type: 'mcq' }), 1);
  assert.equal(inferGrade({ correct: true, ms: 25000, type: 'mcq' }), 2);
  assert.equal(inferGrade({ correct: true, typo: true, ms: 5000, type: 'cloze' }), 2);
  assert.equal(inferGrade({ correct: true, ms: 8000, type: 'mcq' }), 3);
  assert.equal(inferGrade({ correct: true, ms: 2000, type: 'mcq' }), 4);
});
