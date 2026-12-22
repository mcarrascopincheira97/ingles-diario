import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, parseBackup, backupName } from '../js/core/backup.js';
import { review } from '../js/core/srs.js';

const row = (value) => ({ key: value.id, value });
const sample = () => ({
  meta: [{ key: 'listening', value: [{ startedAt: 1, day: 20000, minutes: 10 }] }],
  settings: [{ key: 'app', value: { rate: 'slow', duration: 15 } }],
  cards: [row(review({ id: 'b2-u1-l1-w1' }, 3, 20000))],
  reviews: [row({ id: 1, cardId: 'b2-u1-l1-w1', day: 20000 })],
  sessions: [row({ id: 1, day: 20000, total: 11, correct: 9, minutes: 8 })],
  units: [row({ id: 'b2-u1', part: 2, status: 'active' })],
  tests: [row({ id: 5, date: 5, result: { global: { label: 'B1' } } })],
});
const text = (stores, extra = {}) => JSON.stringify({ ...makeBackup(stores, 1000), ...extra });

test('guardar y restaurar devuelve exactamente lo mismo', () => {
  const { stores, summary } = parseBackup(text(sample()));
  assert.deepEqual(stores, sample());
  assert.deepEqual(summary, { createdAt: 1000, level: 'B1', sessions: 1, cards: 1 });
});

test('un respaldo vacío también se puede restaurar', () => {
  const { stores, summary } = parseBackup(text({}));
  assert.equal(Object.keys(stores).length, 7);
  assert.equal(summary.level, null);
});

test('rechaza archivos ajenos', () => {
  for (const bad of ['', 'hola', '[]', 'null', '{"a":1}', '{"app":"otra","format":1,"stores":{}}']) assert.throws(() => parseBackup(bad), /no es un respaldo/);
});

test('rechaza respaldos de una versión más nueva', () => {
  assert.throws(() => parseBackup(text(sample(), { format: 2 })), /más nueva/);
});

test('rechaza respaldos dañados', () => {
  const damage = [
    (s) => (s.cards = 'x'),
    (s) => delete s.cards[0].value.due,
    (s) => (s.cards[0].key = 'otra'),
    (s) => (s.sessions[0].value.total = null),
    (s) => (s.tests[0].value.result = {}),
    (s) => (s.units[0].value = null),
    (s) => (s.settings[0].value.duration = 'mucho'),
  ];
  for (const fn of damage) {
    const s = sample();
    fn(s);
    assert.throws(() => parseBackup(text(s)), /dañado/);
  }
});

test('el nombre del archivo lleva la fecha', () => {
  assert.equal(backupName(new Date(2026, 0, 5, 12).getTime()), 'ingles-diario-2026-01-05.json');
});
