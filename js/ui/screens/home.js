// Inicio: un solo botón principal para practicar.
import { h, btn } from '../dom.js';
import { DAY_MS, RETEST_DAYS } from '../../core/constants.js';
import { dayNumber } from '../../core/dates.js';
import { sessionKind } from '../../core/session.js';
import { currentUnit, lessonsByUnit } from '../../core/route.js';
import { streak } from '../../core/streak.js';

export async function render(root, ctx) {
  const activeTest = await ctx.db.get('meta', 'activeTest');
  const [last] = await ctx.tests();
  if (!last && !activeTest) return ctx.go('welcome');

  const body = h('div', { class: 'screen-body' }, h('h1', { tabindex: -1 }, 'Inicio'));
  const actions = h('div', { class: 'actions' });

  if (activeTest) {
    body.append(h('div', { class: 'card' }, h('p', { style: 'margin:0' }, 'Tienes un test de nivel sin terminar. Tu avance está guardado.')));
    actions.append(btn('Continuar el test', () => ctx.go(activeTest.phase === 'selfassess' ? 'selfassess' : 'test')));
  }

  if (last && !activeTest) {
    const today = dayNumber();
    const { index } = ctx.content;
    const [unitStates, cards, sessions, saved, listened = []] = await Promise.all([ctx.db.getAll('units'), ctx.db.getAll('cards'), ctx.db.getAll('sessions'), ctx.db.get('meta', 'activeSession'), ctx.db.get('meta', 'listening')]);
    const states = new Map(unitStates.map((u) => [u.id, u]));
    const resume = saved?.plan.day === today;
    const done = !resume && sessions.at(-1)?.day === today;
    const kind = sessionKind({ index, states, sessions, today });
    const unit = currentUnit(index.units, states);
    const lessons = unit && lessonsByUnit({ units: index.units, states, work: ctx.settings.work }).get(unit.id);
    const run = streak([...sessions, ...listened].map((s) => s.day), today);
    const part = states.get(unit?.id)?.part ?? 0;
    const due = cards.filter((c) => c.due <= today).length;

    const texts = {
      daily: () => [`Lección ${Math.floor(part / 2) + 1} de ${unit.lessons.length}`, lessons[Math.floor(part / 2)]?.title],
      control: () => ['Control de la unidad', '12 preguntas. Apruebas con 80%.'],
      reinforce: () => ['Refuerzo', 'Repasas lo que falló en el control antes de repetirlo.'],
      return: () => ['Qué bueno verte de nuevo', 'Partimos con un repaso corto, sin contenido nuevo.'],
      review: () => ['Repaso', 'Terminaste todas las unidades disponibles. Sigue repasando.'],
    };
    const [title, detail] = texts[kind]();
    body.append(
      h('div', { class: 'card' },
        h('span', { class: 'eyebrow' }, done ? 'Listo por hoy · lo que sigue' : resume ? 'Sesión sin terminar' : 'Hoy'),
        h('h2', { style: 'margin:4px 0 6px' }, unit ? unit.title : 'Repaso'),
        h('p', { style: 'margin:0 0 4px' }, h('strong', {}, title), detail ? `: ${detail}` : ''),
        h('p', { class: 'muted small', style: 'margin:0' }, [`Unos ${ctx.settings.duration} minutos`, due ? `${due} ${due === 1 ? 'repaso pendiente' : 'repasos pendientes'}` : null].filter(Boolean).join(' · ')),
        run.count ? h('p', { class: 'small', style: 'margin:10px 0 0' }, `Racha: ${run.count} ${run.count === 1 ? 'día' : 'días'}`, run.lastChance ? '. Practica hoy para mantenerla.' : '') : null),
    );
    body.append(
      h('div', { class: 'card' },
        h('span', { class: 'eyebrow' }, 'Tu nivel estimado'),
        h('div', { class: 'level-line' },
          h('p', { class: 'big-level' }, last.result.global.label),
          btn('Ver resultado', () => ctx.go('result', { testId: last.id }), 'text', { class: 'btn btn-text btn-small', style: 'width:auto' }))),
    );

    body.append(
      h('div', { class: 'card' },
        h('h2', { style: 'margin:0 0 6px' }, 'Modo escucha'),
        h('p', { class: 'muted small', style: 'margin:0 0 12px' }, 'Escucha frases en inglés y español sin tocar la pantalla.'),
        btn('Abrir modo escucha', () => ctx.go('listening'), 'secondary')),
    );

    const nextTest = last.date + RETEST_DAYS * DAY_MS;
    if (Date.now() >= nextTest) body.append(btn('Repetir el test de nivel', () => ctx.go('test'), 'secondary'));

    const start = () => ctx.go('session');
    actions.append(resume ? btn('Continuar la sesión', start) : done ? btn('Hacer otra sesión', start, 'secondary') : btn('Empezar hoy', start));
  }

  root.append(body, actions);
}
