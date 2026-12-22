import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexUnits } from '../js/core/session.js';
import { silence, listeningPool, playlist, buildTrack, markAt, FRAME_BYTES, FRAME_SECONDS } from '../js/core/listening.js';

const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const index = indexUnits(json('content/manifest.json').units.map((f) => json(`content/${f}`)));
const take = (it, n) => Array.from({ length: n }, () => it.next().value);
const fake = (n) => new Uint8Array(n * FRAME_BYTES);

test('el silencio son cuadros MP3 completos y mudos', () => {
  const s = silence(1.2);
  assert.equal(s.length, 50 * FRAME_BYTES);
  for (let i = 0; i < s.length; i += FRAME_BYTES) assert.deepEqual([...s.slice(i, i + 6)], [0xff, 0xf3, 0x84, 0xc4, 0, 0]);
});

test('sin avance, practica las primeras frases de la ruta', () => {
  const pool = listeningPool({ index, states: new Map(), cards: [] });
  assert.equal(pool.length, 40);
  assert.ok(pool.every((p) => p.id.startsWith('b2-u1-') && p.en && p.es && !/[{}]/.test(p.en)));
});

test('con avance, van primero las palabras y frases ya vistas', () => {
  const cards = index.units[0].lessons[0].words.map((w) => ({ id: w.id }));
  const pool = listeningPool({ index, states: new Map([['b2-u1', { part: 2, status: 'active' }]]), cards });
  assert.ok(pool.slice(0, 8).every((p) => p.id.startsWith('b2-u1-l1-')));
  assert.equal(new Set(pool.map((p) => p.id)).size, pool.length);
});

test('nada se repite hasta escuchar todo, ni dos veces seguidas', () => {
  const pool = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  for (let seed = 1; seed < 60; seed++) {
    const ids = take(playlist(pool, seed), 40).map((p) => p.id);
    for (let i = 0; i < 40; i += 4) assert.equal(new Set(ids.slice(i, i + 4)).size, 4);
    for (let i = 1; i < 40; i++) assert.notEqual(ids[i], ids[i - 1]);
  }
});

test('el audio dura lo pedido y sus marcas siguen el orden inglés, español, inglés', () => {
  const pool = listeningPool({ index, states: new Map(), cards: [] });
  const sounds = new Map(pool.flatMap((p) => [[p.id, fake(100)], [`${p.id}-es`, fake(110)]]));
  for (const minutes of [10, 20, 30]) {
    const { parts, marks, duration } = buildTrack({ pool, sounds, minutes, seed: 7 });
    assert.ok(duration >= minutes * 60 && duration < minutes * 60 + 30);
    const bytes = parts.reduce((a, p) => a + p.length, 0);
    assert.ok(Math.abs((bytes / FRAME_BYTES) * FRAME_SECONDS - duration) < 0.01);
    marks.forEach((m, i) => assert.equal(m.stage, ['en', 'es', 'again'][i % 3]));
    assert.equal(markAt(marks, 0), marks[0]);
    assert.equal(markAt(marks, marks[4].t + 0.5), marks[4]);
    assert.equal(markAt(marks, duration + 9), marks.at(-1));
  }
});

test('omite frases sin audio y no se cuelga si no hay ninguna', () => {
  const pool = [{ id: 'a' }, { id: 'b' }];
  const only = buildTrack({ pool, sounds: new Map([['a', fake(50)], ['a-es', fake(50)], ['b', fake(50)]]), minutes: 1, seed: 1 });
  assert.ok(only.marks.length && only.marks.every((m) => m.item.id === 'a'));
  assert.equal(buildTrack({ pool, sounds: new Map(), minutes: 10, seed: 1 }).marks.length, 0);
});

test('todos los audios publicados tienen el formato que permite unirlos', () => {
  for (const file of Object.values(json('audio/index.json'))) {
    const b = readFileSync(new URL(`../audio/${file}`, import.meta.url));
    assert.equal(b.length % FRAME_BYTES, 0, file);
    for (let i = 0; i < b.length; i += FRAME_BYTES) assert.equal(b.readUInt32BE(i), 0xfff384c4, file);
  }
});
