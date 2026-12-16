// Resultado del test de nivel.

import { h, en, btn, formatDate } from '../dom.js';
import { SKILLS, SKILL_NAMES_ES, LEVELS, levelName } from '../../core/constants.js';
import { CONFIDENCE_TEXT } from '../../core/level.js';

const row = (label, value, note) =>
  h('div', { class: 'row' }, h('span', {}, label), h('span', {}, h('strong', {}, value), note ? h('span', { class: 'muted small' }, ` ${note}`) : null));

export async function render(root, ctx, { testId } = {}) {
  const tests = await ctx.tests();
  const idx = testId ? tests.findIndex((t) => t.id === testId) : 0;
  const t = tests[idx];
  if (!t) return ctx.go('home');
  const prev = tests[idx + 1];
  const r = t.result;

  const wrong = t.results.filter((x) => !x.correct);
  const review = wrong.map((x) => {
    const item = ctx.content.itemsById.get(x.id);
    if (!item) return null;
    const passage = item.passageId ? ctx.content.passagesById.get(item.passageId) : null;
    return h('div', { class: 'review-item' },
      passage ? en(passage.text, 'p', { class: 'muted small passage' }) : null,
      item.audio ? h('p', { class: 'muted small' }, 'Audio: ', en(Array.isArray(item.audio) ? item.audio.join(' / ') : item.audio)) : null,
      en(item.prompt, 'p', { style: 'font-weight:600' }),
      h('p', { class: 'small' },
        h('span', { class: 'bad' }, x.dontKnow ? 'Marcaste «No lo sé»' : ['Tu respuesta: ', en(x.chosen ?? '—')]),
        h('br'),
        h('span', { class: 'ok' }, 'Correcta: ', en(item.answer)),
      ),
      h('p', { class: 'small' }, item.explanation),
    );
  });

  const comparison = prev
    ? [
        h('h2', {}, `Comparación con tu test del ${formatDate(prev.date)}`),
        h('div', { class: 'card rows' },
          row('Nivel global', `${prev.result.global.label} → ${r.global.label}`),
          ...SKILLS.map((s) => row(SKILL_NAMES_ES[s], `${prev.result.bySkill[s].label} → ${r.bySkill[s].label}`)),
        ),
      ]
    : null;

  root.append(
    h('div', { class: 'screen-body' },
      h('h1', { tabindex: -1 }, 'Tu resultado'),
      h('p', { class: 'notice' }, 'Es una estimación para orientar tu práctica, no una certificación oficial de nivel.'),
      h('div', { class: 'card' },
        h('p', { class: 'muted small', style: 'margin:0' }, 'Nivel global estimado'),
        h('p', { class: 'big-level' }, r.global.label),
        h('p', { style: 'margin:8px 0 4px' }, h('strong', {}, `Confiabilidad: ${r.confidence}`)),
        h('p', { class: 'muted small', style: 'margin:0' }, CONFIDENCE_TEXT[r.confidence]),
      ),

      h('h2', {}, 'Medido en el test'),
      h('div', { class: 'card rows' },
        ...SKILLS.map((s) => {
          const b = r.bySkill[s];
          return row(SKILL_NAMES_ES[s], b.label, b.n ? `(${Math.round(b.acc * 100)}% de ${b.n}${b.tentative ? ', orientativo' : ''})` : '(sin preguntas)');
        }),
      ),
      h('p', { class: 'muted small' }, '«Orientativo» significa que hubo pocas preguntas de esa habilidad.'),

      h('h2', {}, 'Autoevaluado (no medido)'),
      h('div', { class: 'card rows' },
        row('Hablar', levelName(r.selfAssessed.speaking ?? -1)),
        row('Escribir', levelName(r.selfAssessed.writing ?? -1)),
      ),

      h('h2', {}, 'Tus fortalezas'),
      h('ul', { class: 'plain' }, r.strengths.map((s) => h('li', {}, s))),

      h('h2', {}, 'Tus 3 brechas principales'),
      h('ul', { class: 'plain' }, r.gaps.map((g) => h('li', {}, g))),

      h('h2', {}, 'Dónde partes'),
      h('p', {}, `En la primera unidad del nivel ${LEVELS[r.startLevelIdx]}. La ruta repasará también tus brechas de niveles anteriores.`),

      comparison,

      wrong.length
        ? h('details', {}, h('summary', {}, `Revisar mis respuestas incorrectas (${wrong.length})`), review)
        : h('p', { class: 'muted' }, 'No tuviste respuestas incorrectas.'),
      h('p', { class: 'muted small' }, `Test del ${formatDate(t.date)} · ${t.results.length} preguntas.`),
    ),
    h('div', { class: 'actions' }, btn('Ir al inicio', () => ctx.go('home'))),
  );
}
