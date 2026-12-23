// Progreso: práctica de los últimos 7 días, palabras y tests.
import { h, btn, formatDate } from '../dom.js';
import { dayNumber } from '../../core/dates.js';
import { MASTERED_DAYS } from '../../core/srs.js';
import { LEVELS, DAY_MS, RETEST_DAYS } from '../../core/constants.js';
import { levelProgress } from '../../core/route.js';
import { streak } from '../../core/streak.js';

export async function render(root, ctx) {
  const today = dayNumber();
  const [sessions, cards, tests, listened = [], units] = await Promise.all([ctx.db.getAll('sessions'), ctx.db.getAll('cards'), ctx.tests(), ctx.db.get('meta', 'listening'), ctx.db.getAll('units')]);
  const week = sessions.filter((s) => today - s.day < 7);
  const heard = listened.filter((x) => today - x.day < 7);
  const words = cards.filter((c) => ctx.content.index.words.has(c.id));
  const days = new Set([...week, ...heard].map((s) => s.day)).size;
  const minutes = [...week, ...heard].reduce((a, s) => a + s.minutes, 0);
  const stat = (n, label) => h('div', { class: 'stat' }, h('strong', {}, String(n)), label);
  const run = streak([...sessions, ...listened].map((s) => s.day), today);
  const runText = !run.count
    ? 'Practica hoy para empezar una racha.'
    : run.lastChance ? 'Ayer no practicaste. Si practicas hoy, la mantienes.' : run.doneToday ? 'Hoy ya practicaste.' : 'Practica hoy para sumar un día.';

  // Avance hacia el nivel que sigue al del último test.
  const next = tests.length ? LEVELS[tests[0].result.global.levelIdx + 1] : null;
  const retest = tests.length ? tests[0].date + RETEST_DAYS * DAY_MS : 0;
  const lp = next && levelProgress({ units: ctx.content.index.units, states: new Map(units.map((u) => [u.id, u])), level: next });
  const levelBlock = lp && [
    h('h2', {}, `Camino a ${next}`),
    lp.units
      ? h('div', { class: 'card' },
        h('p', { class: 'level-line', style: 'margin:0 0 10px' }, h('strong', {}, `${lp.percent}%`), h('span', { class: 'muted small' }, `${lp.passed} de ${lp.units} unidades aprobadas`)),
        h('div', { class: 'progress', role: 'progressbar', 'aria-label': `Avance en las unidades ${next}`, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': lp.percent }, h('div', { style: `width:${lp.percent}%` })),
        h('p', { class: 'muted small', style: 'margin:12px 0 0' }, `Es tu avance en las unidades ${next} disponibles hoy. Tu nivel se confirma al repetir el test.`))
      : h('p', { class: 'muted' }, `Todavía no hay unidades ${next} en la app.`),
  ];

  root.append(
    h('div', { class: 'screen-body' },
      h('h1', { tabindex: -1 }, 'Progreso'),
      h('h2', {}, 'Racha'),
      h('div', { class: 'card' },
        h('p', { class: 'level-line', style: 'margin:0 0 6px' }, h('span', { class: 'big-level' }, `${run.count} ${run.count === 1 ? 'día' : 'días'}`)),
        h('p', { class: 'muted small', style: 'margin:0' }, `${runText} Un día perdido no la rompe si retomas al siguiente.`)),
      levelBlock,
      h('h2', {}, 'Últimos 7 días'),
      h('div', { class: 'stats' },
        stat(days, days === 1 ? 'día' : 'días'),
        stat(minutes, minutes === 1 ? 'minuto' : 'minutos'),
        stat(week.length, week.length === 1 ? 'sesión' : 'sesiones')),
      h('h2', {}, 'Palabras y expresiones'),
      h('div', { class: 'stats', style: 'grid-template-columns:1fr 1fr' },
        stat(words.length, 'en estudio'),
        stat(words.filter((c) => c.interval >= MASTERED_DAYS).length, 'dominadas')),
      h('p', { class: 'muted small' }, `Una palabra cuenta como dominada cuando su próximo repaso es en ${MASTERED_DAYS} días o más.`),
      h('h2', {}, 'Tests de nivel'),
      tests.length
        ? tests.map((t) => btn(`${t.result.global.label} · ${formatDate(t.date)}`, () => ctx.go('result', { testId: t.id }), 'secondary', { style: 'margin-bottom:8px' }))
        : h('p', { class: 'muted' }, 'Todavía no hay tests.'),
      retest > Date.now() ? h('p', { class: 'muted small' }, `Podrás repetir el test desde el ${formatDate(retest)}.`) : null,
    ),
  );
}
