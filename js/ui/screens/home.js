// Inicio. En la etapa (b) aquí estará el botón "Empezar hoy" de la sesión diaria.

import { h, btn, formatDate } from '../dom.js';
import { DAY_MS, RETEST_DAYS } from '../../core/constants.js';

export async function render(root, ctx) {
  const active = await ctx.db.get('meta', 'activeTest');
  const [last] = await ctx.tests();
  if (!last && !active) return ctx.go('welcome');

  const body = h('div', { class: 'screen-body' }, h('h1', { tabindex: -1 }, 'Inicio'));
  const actions = h('div', { class: 'actions' });

  if (active) {
    body.append(h('div', { class: 'card' }, h('p', { style: 'margin:0' }, 'Tienes un test de nivel sin terminar. Tu avance está guardado.')));
    actions.append(btn('Continuar el test', () => ctx.go(active.phase === 'selfassess' ? 'selfassess' : 'test')));
  }

  if (last) {
    const r = last.result;
    body.append(
      h('div', { class: 'card' },
        h('p', { class: 'muted small', style: 'margin:0' }, 'Tu nivel estimado'),
        h('p', { class: 'big-level', style: 'font-size:48px' }, r.global.label),
        h('p', { class: 'muted small' }, `Test del ${formatDate(last.date)} · confiabilidad ${r.confidence}`),
        btn('Ver resultado completo', () => ctx.go('result', { testId: last.id }), 'text', { class: 'btn btn-text btn-small' }),
      ),
    );

    if (!active) {
      const nextTest = last.date + RETEST_DAYS * DAY_MS;
      if (Date.now() >= nextTest) {
        body.append(btn('Repetir el test de nivel', () => ctx.go('test'), 'secondary'));
      } else {
        body.append(h('p', { class: 'muted small' }, `Podrás repetir el test desde el ${formatDate(nextTest)}.`));
      }
      body.append(h('p', { class: 'muted small', style: 'margin-top:16px' }, 'La sesión diaria se habilita en la etapa (b) del desarrollo.'));
      actions.append(btn('Empezar hoy', null, 'primary', { disabled: true, 'aria-describedby': 'soon' }));
      actions.append(h('span', { id: 'soon', class: 'sr-only' }, 'Disponible en la próxima etapa'));
    }
  }

  root.append(body, actions);
}
