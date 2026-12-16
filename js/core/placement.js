// Motor del test de nivel adaptativo. Lógica pura: sin DOM ni base de datos,
// para poder probarla con node --test.
//
// Reglas (explicadas en el plan):
// - Bloques de 5 ítems del mismo nivel, rotando habilidades.
// - Empieza en A2.
// - 4 o 5 aciertos (>= 80%) sube un nivel; 3 se queda; 2 o menos (<= 40%) baja.
// - Termina cuando el nivel se estabiliza (mínimo 20 ítems), o a los 40 ítems,
//   o a los 15 minutos de tiempo activo, lo que ocurra primero.
// - "No lo sé" cuenta como error.
//
// El estado es un objeto JSON plano: se puede guardar y retomar.

import { LEVELS } from './constants.js';
import { pick, shuffle } from './rng.js';

export const RULES = {
  startLevel: 1, // A2
  blockSize: 5,
  upRatio: 0.8,
  downRatio: 0.4,
  minItems: 20,
  maxItems: 40,
  maxActiveMs: 15 * 60 * 1000,
  itemMsCap: 2 * 60 * 1000, // un ítem cuenta como máximo 2 minutos
  passAcc: 0.7,
  passN: 8,
  failAcc: 0.5,
  failN: 5,
};

const indexCache = new WeakMap();

function indexOf(bank) {
  let idx = indexCache.get(bank);
  if (!idx) {
    const byId = new Map(bank.items.map((it) => [it.id, it]));
    const passageQuestions = new Map();
    for (const it of bank.items) {
      if (it.passageId) {
        if (!passageQuestions.has(it.passageId)) passageQuestions.set(it.passageId, []);
        passageQuestions.get(it.passageId).push(it.id);
      }
    }
    idx = { byId, passageQuestions };
    indexCache.set(bank, idx);
  }
  return idx;
}

export function createPlacement(bank, { excludeIds = [], seed = Date.now(), now = Date.now() } = {}) {
  return {
    version: 1,
    startedAt: now,
    levelIdx: RULES.startLevel,
    queue: [],
    blocks: [],
    results: [],
    usedIds: [],
    excludeIds: [...excludeIds],
    rng: seed >>> 0,
    activeMs: 0,
    finished: false,
    reason: null,
  };
}

// Devuelve el ítem que toca responder, o null si el test terminó.
export function currentItem(state, bank) {
  if (state.finished) return null;
  if (state.queue.length === 0 && !buildBlock(state, bank)) {
    finish(state, 'banco');
    return null;
  }
  return indexOf(bank).byId.get(state.queue[0]);
}

export function submitAnswer(state, bank, { correct, dontKnow = false, ms = 0, chosen = null }) {
  if (state.finished || state.queue.length === 0) return state;
  const id = state.queue.shift();
  const item = indexOf(bank).byId.get(id);
  state.usedIds.push(id);
  state.results.push({
    id,
    level: item.level,
    skill: item.skill,
    focus: item.focus,
    correct: Boolean(correct) && !dontKnow,
    dontKnow: Boolean(dontKnow),
    chosen,
    ms: Math.round(ms),
  });
  state.activeMs += Math.min(Math.max(ms, 0), RULES.itemMsCap);

  if (state.results.length >= RULES.maxItems) finish(state, 'limite-items');
  else if (state.activeMs >= RULES.maxActiveMs) finish(state, 'limite-tiempo');
  else if (state.queue.length === 0) endBlock(state);
  return state;
}

export function levelStats(results) {
  const stats = LEVELS.map(() => ({ n: 0, correct: 0, acc: 0 }));
  for (const r of results) {
    const s = stats[LEVELS.indexOf(r.level)];
    s.n++;
    if (r.correct) s.correct++;
  }
  for (const s of stats) s.acc = s.n ? s.correct / s.n : 0;
  return stats;
}

// ¿El nivel ya se estabilizó? Hay un nivel aprobado con suficientes ítems y el
// siguiente queda reprobado (o el aprobado es C1, o A1 queda reprobado).
export function isStable(results) {
  const stats = levelStats(results);
  for (let L = 0; L < LEVELS.length; L++) {
    const s = stats[L];
    if (s.n >= RULES.passN && s.acc >= RULES.passAcc) {
      if (L === LEVELS.length - 1) return true;
      const up = stats[L + 1];
      if (up.n >= RULES.failN && up.acc <= RULES.failAcc) return true;
    }
  }
  const a1 = stats[0];
  return a1.n >= RULES.passN && a1.acc <= RULES.failAcc;
}

export function progress(state) {
  return {
    answered: state.results.length,
    max: RULES.maxItems,
    activeMs: state.activeMs,
  };
}

function finish(state, reason) {
  state.finished = true;
  state.reason = reason;
  state.queue = [];
}

function endBlock(state) {
  const block = state.blocks[state.blocks.length - 1];
  const ids = new Set(block.ids);
  const res = state.results.filter((r) => ids.has(r.id));
  block.correct = res.filter((r) => r.correct).length;
  const ratio = block.correct / res.length;
  if (ratio >= RULES.upRatio) state.levelIdx = Math.min(LEVELS.length - 1, state.levelIdx + 1);
  else if (ratio <= RULES.downRatio) state.levelIdx = Math.max(0, state.levelIdx - 1);
  block.nextLevelIdx = state.levelIdx;

  if (state.results.length >= RULES.minItems && isStable(state.results)) finish(state, 'estable');
}

function buildBlock(state, bank) {
  const { passageQuestions } = indexOf(bank);
  const level = LEVELS[state.levelIdx];
  const used = new Set(state.usedIds);
  const excluded = new Set(state.excludeIds);

  let avail = bank.items.filter((it) => it.level === level && !used.has(it.id) && !excluded.has(it.id));
  // Si los ítems recientes dejan el nivel sin material, se permite reutilizarlos.
  if (avail.length < RULES.blockSize) {
    avail = bank.items.filter((it) => it.level === level && !used.has(it.id));
  }
  if (avail.length < 3) return false;

  const availIds = new Set(avail.map((it) => it.id));
  const block = [];

  // 1) Un texto de lectura completo (sus 1 o 2 preguntas), si hay alguno disponible.
  const passages = [...new Set(avail.filter((it) => it.passageId).map((it) => it.passageId))]
    .filter((pid) => passageQuestions.get(pid).every((id) => availIds.has(id)))
    .sort();
  let readingIds = [];
  if (passages.length) {
    readingIds = [...passageQuestions.get(pick(state, passages))].sort();
  }

  // 2) Completar con vocabulario, gramática y escucha, la habilidad menos usada primero.
  const skillCount = { vocabulary: 0, grammar: 0, listening: 0 };
  for (const r of state.results) if (r.level === level && r.skill in skillCount) skillCount[r.skill]++;
  const pool = avail.filter((it) => !it.passageId);
  const target = RULES.blockSize - readingIds.length;
  while (block.length < target && pool.length) {
    const skillsLeft = Object.keys(skillCount).filter((s) => pool.some((it) => it.skill === s));
    let candidates = pool;
    if (skillsLeft.length) {
      const min = Math.min(...skillsLeft.map((s) => skillCount[s]));
      const skill = pick(state, skillsLeft.filter((s) => skillCount[s] === min).sort());
      candidates = pool.filter((it) => it.skill === skill);
      skillCount[skill]++;
    }
    const chosen = pick(state, candidates);
    block.push(chosen.id);
    pool.splice(pool.indexOf(chosen), 1);
  }

  const ids = [...shuffle(state, block), ...readingIds];
  // Si no alcanzó (pocos ítems), completar con preguntas de lectura sueltas.
  if (ids.length < RULES.blockSize) {
    for (const it of avail) {
      if (ids.length >= RULES.blockSize) break;
      if (!ids.includes(it.id)) ids.push(it.id);
    }
  }
  state.queue = [...ids];
  state.blocks.push({ levelIdx: state.levelIdx, ids, correct: null });
  return true;
}
