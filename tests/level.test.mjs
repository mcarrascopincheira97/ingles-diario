import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateLevel, buildResult, confidence, selfAssessLevel } from '../js/core/level.js';

const mk = (level, n, ok, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({ level, correct: i < ok, skill: 'grammar', focus: `foco-${level}`, ...extra }));

test('nivel = el más alto aprobado con 70%', () => {
  const r = estimateLevel([...mk('A2', 5, 5), ...mk('B1', 10, 8), ...mk('B2', 10, 3)]);
  assert.equal(r.label, 'B1');
  assert.equal(r.plus, false);
});

test('"+" cuando el siguiente nivel queda entre 50% y 69%', () => {
  const r = estimateLevel([...mk('B1', 10, 8), ...mk('B2', 10, 6)]);
  assert.equal(r.label, 'B1+');
});

test('niveles bajo el primero medido se asumen logrados si te fue >= 50%', () => {
  const r = estimateLevel([...mk('A2', 10, 6)]);
  assert.equal(r.label, 'A1+');
});

test('Pre-A1 si A1 queda reprobado', () => {
  const r = estimateLevel([...mk('A2', 5, 1), ...mk('A1', 10, 3)]);
  assert.equal(r.label, 'Pre-A1');
});

test('un nivel inferior claramente reprobado impide aprobar uno superior', () => {
  const r = estimateLevel([...mk('A2', 10, 4), ...mk('B1', 5, 4)]);
  // A2 reprobado (40%): no se reconoce B1 y tampoco se asume A1.
  assert.equal(r.levelIdx, -1);
});

test('C1 es el techo del test', () => {
  const r = estimateLevel([...mk('B2', 10, 10), ...mk('C1', 10, 9)]);
  assert.equal(r.label, 'C1');
});

test('confiabilidad', () => {
  const stats = [{ n: 0 }, { n: 0 }, { n: 10 }, { n: 10 }, { n: 0 }];
  assert.equal(confidence('estable', stats, 2), 'alta');
  assert.equal(confidence('estable', [{ n: 0 }, { n: 0 }, { n: 10 }, { n: 5 }, { n: 0 }], 2), 'media');
  assert.equal(confidence('limite-items', stats, 2), 'baja');
});

test('resultado completo: habilidades, brechas y unidad de inicio', () => {
  const results = [
    ...mk('A2', 5, 5, { skill: 'vocabulary' }),
    ...mk('B1', 5, 4, { skill: 'grammar' }),
    ...mk('B1', 5, 3, { skill: 'listening', focus: 'Escucha de números' }),
    ...mk('B2', 3, 0, { skill: 'grammar', focus: 'Tercer condicional' }),
    ...mk('B2', 2, 1, { skill: 'reading' }),
    ...mk('C1', 2, 0, { skill: 'reading', focus: 'Inversión' }),
  ];
  const r = buildResult({ results, reason: 'estable', selfAssessed: { speaking: 1, writing: 2 } });
  assert.equal(r.global.label, 'B1');
  assert.equal(r.startLevelIdx, 3); // empieza la ruta en B2
  assert.equal(r.gaps[0], 'Tercer condicional');
  assert.ok(!r.gaps.includes('Inversión'), 'errores de C1 no son brechas para un B1');
  assert.equal(r.gaps.length, 3);
  assert.equal(r.bySkill.vocabulary.tentative, true);
  assert.ok(r.strengths.length >= 1);
  assert.deepEqual(r.selfAssessed, { speaking: 1, writing: 2 });
});

test('autoevaluación: nivel más alto con 2 de 3, sin saltos', () => {
  assert.equal(selfAssessLevel({ A1: [1, 1, 1], A2: [1, 1, 0], B1: [1, 0, 0] }), 1);
  assert.equal(selfAssessLevel({ A1: [1, 0, 0], A2: [1, 1, 1] }), -1);
  assert.equal(selfAssessLevel({}), -1);
});
