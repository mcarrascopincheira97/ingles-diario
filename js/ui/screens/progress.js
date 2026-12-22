// Progreso: práctica de los últimos 7 días, palabras y tests.
import { h, btn, formatDate } from '../dom.js';
import { dayNumber } from '../../core/dates.js';
import { MASTERED_DAYS } from '../../core/srs.js';

export async function render(root, ctx) {
  const today = dayNumber();
  const [sessions, cards, tests, listened = []] = await Promise.all([ctx.db.getAll('sessions'), ctx.db.getAll('cards'), ctx.tests(), ctx.db.get('meta', 'listening')]);
  const week = sessions.filter((s) => today - s.day < 7);
  const heard = listened.filter((x) => today - x.day < 7);
  const words = cards.filter((c) => ctx.content.index.words.has(c.id));
  const days = new Set([...week, ...heard].map((s) => s.day)).size;
  const minutes = [...week, ...heard].reduce((a, s) => a + s.minutes, 0);
  const stat = (n, label) => h('div', { class: 'stat' }, h('strong', {}, String(n)), label);
  root.append(
    h('div', { class: 'screen-body' },
      h('h1', { tabindex: -1 }, 'Progreso'),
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
    ),
  );
}
