// Cálculo del nivel a partir de las respuestas del test. Lógica pura.

import { LEVELS, SKILLS, SKILL_NAMES_ES, levelName } from './constants.js';
import { levelStats } from './placement.js';

const GLOBAL_OPTS = { passAcc: 0.7, minN: 5, minPlusN: 3, plusAcc: 0.5, lowerFloor: 0.6 };
const SKILL_OPTS = { passAcc: 0.66, minN: 2, minPlusN: 2, plusAcc: 0.5, lowerFloor: 0.5 };

// Nivel = el más alto aprobado (>= passAcc con al menos minN ítems), siempre que
// ningún nivel inferior medido esté claramente reprobado.
// "plus" = el nivel siguiente quedó entre 50% y 69%: vas en camino.
export function estimateLevel(results, opts = GLOBAL_OPTS) {
  const stats = levelStats(results);
  let best = -1;
  for (let L = 0; L < LEVELS.length; L++) {
    const s = stats[L];
    if (s.n < opts.minN || s.acc < opts.passAcc) continue;
    const lowerFails = stats.slice(0, L).some((x) => x.n >= opts.minN && x.acc < opts.lowerFloor);
    if (!lowerFails) best = L;
  }
  // Niveles bajo el primero medido no se midieron. Si en el primero medido te fue
  // razonablemente (>= 50%), se asume que los inferiores están logrados.
  const lowest = stats.findIndex((s) => s.n > 0);
  if (lowest > 0 && stats[lowest].acc >= opts.plusAcc) best = Math.max(best, lowest - 1);

  let plus = false;
  if (best < LEVELS.length - 1) {
    const next = stats[best + 1];
    plus = next.n >= opts.minPlusN && next.acc >= opts.plusAcc;
  }
  return { levelIdx: best, plus, label: levelName(best) + (plus ? '+' : ''), stats };
}

export function confidence(reason, stats, levelIdx) {
  if (reason !== 'estable') return 'baja';
  if (levelIdx < 0) return stats[0].n >= 10 ? 'alta' : 'media';
  if (levelIdx === LEVELS.length - 1) return stats[levelIdx].n >= 10 ? 'alta' : 'media';
  return stats[levelIdx].n >= 10 && stats[levelIdx + 1].n >= 10 ? 'alta' : 'media';
}

export const CONFIDENCE_TEXT = {
  alta: 'El test se estabilizó con suficientes preguntas en tu nivel y en el siguiente.',
  media: 'El test se estabilizó, pero con pocas preguntas en algún nivel. Tómalo como aproximado.',
  baja: 'El test terminó por límite de preguntas o tiempo antes de estabilizarse. Repítelo en 4 semanas.',
};

// Resultado completo para guardar y mostrar.
export function buildResult({ results, reason, selfAssessed = {} }) {
  const global = estimateLevel(results);
  const conf = confidence(reason, global.stats, global.levelIdx);

  const bySkill = {};
  for (const skill of SKILLS) {
    const rs = results.filter((r) => r.skill === skill);
    const est = estimateLevel(rs, SKILL_OPTS);
    const correct = rs.filter((r) => r.correct).length;
    bySkill[skill] = {
      levelIdx: est.levelIdx,
      plus: est.plus,
      label: rs.length ? est.label : '—',
      n: rs.length,
      acc: rs.length ? correct / rs.length : 0,
      tentative: rs.length < 6,
    };
  }

  return {
    global: { levelIdx: global.levelIdx, plus: global.plus, label: global.label },
    confidence: conf,
    reason,
    bySkill,
    selfAssessed,
    strengths: strengths(bySkill, global.levelIdx),
    gaps: gaps(results, global.levelIdx, bySkill),
    startLevelIdx: Math.min(LEVELS.length - 1, global.levelIdx + 1),
    stats: global.stats.map(({ n, correct }) => ({ n, correct })),
  };
}

function strengths(bySkill, globalIdx) {
  const measured = SKILLS.filter((s) => bySkill[s].n > 0).sort(
    (a, b) => bySkill[b].levelIdx - bySkill[a].levelIdx || bySkill[b].acc - bySkill[a].acc,
  );
  const strong = measured.filter(
    (s) => bySkill[s].levelIdx > globalIdx || (bySkill[s].levelIdx === globalIdx && bySkill[s].acc >= 0.75),
  );
  const list = (strong.length ? strong : measured.slice(0, 1)).slice(0, 2);
  return list.map((s) => `${SKILL_NAMES_ES[s]} (${bySkill[s].label})`);
}

// Brechas: los temas ("focus") con más errores en tu nivel o en el siguiente.
// Un error en un nivel muy superior al tuyo es esperable y no cuenta como brecha.
function gaps(results, globalIdx, bySkill) {
  const limit = globalIdx + 1;
  const byFocus = new Map();
  for (const r of results) {
    const L = LEVELS.indexOf(r.level);
    if (r.correct || L > limit || !r.focus) continue;
    const g = byFocus.get(r.focus) || { focus: r.focus, errors: 0, minLevel: L };
    g.errors++;
    g.minLevel = Math.min(g.minLevel, L);
    byFocus.set(r.focus, g);
  }
  const list = [...byFocus.values()]
    .sort((a, b) => b.errors - a.errors || a.minLevel - b.minLevel || a.focus.localeCompare(b.focus))
    .slice(0, 3)
    .map((g) => g.focus);
  if (list.length < 3) {
    const weakest = SKILLS.filter((s) => bySkill[s].n > 0).sort((a, b) => bySkill[a].acc - bySkill[b].acc);
    for (const s of weakest) {
      if (list.length >= 3) break;
      const label = `${SKILL_NAMES_ES[s]} en general`;
      if (!list.includes(label)) list.push(label);
    }
  }
  return list;
}

// Autoevaluación: el nivel más alto en que marcaste al menos 2 de 3 "puedo...",
// sin saltarte niveles.
export function selfAssessLevel(checksByLevel) {
  let best = -1;
  for (let L = 0; L < LEVELS.length; L++) {
    const checks = checksByLevel[LEVELS[L]] || [];
    if (checks.filter(Boolean).length >= 2) best = L;
    else break;
  }
  return best;
}
