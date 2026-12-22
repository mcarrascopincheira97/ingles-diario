// Ajustes: duración de la sesión, velocidad de voz y reinicio del progreso.

import { h, btn } from '../dom.js';
import { DEFAULT_SETTINGS } from '../../db.js';

export async function render(root, ctx) {
  // Grupo de botones donde solo uno queda elegido.
  function choices(key, options) {
    const buttons = options.map(([value, label]) => {
      const b = h('button', { type: 'button', class: 'option center', 'aria-pressed': String(ctx.settings[key] === value) }, label);
      b.addEventListener('click', async () => {
        await ctx.saveSettings({ [key]: value });
        buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      });
      return b;
    });
    return h('div', { class: 'segmented', role: 'group', 'aria-labelledby': `${key}-label` }, buttons);
  }

  ctx.audio.preload('sample');

  async function reset() {
    if (!confirm('¿Borrar todo tu progreso? Se eliminarán tus tests, tu avance y tus ajustes.')) return;
    if (!confirm('Esta acción no se puede deshacer. ¿Borrar de todos modos?')) return;
    await ctx.db.clearAll();
    ctx.settings = { ...DEFAULT_SETTINGS };
    ctx.go('welcome');
  }

  let version = '—';
  try {
    const keys = await caches.keys();
    version = keys.find((k) => k.startsWith('ingles-'))?.replace('ingles-', '') ?? '—';
  } catch {
    /* sin caché */
  }

  root.append(
    h('div', { class: 'screen-body' },
      h('h1', { tabindex: -1 }, 'Ajustes'),

      h('h2', { id: 'duration-label' }, 'Duración de la sesión'),
      choices('duration', [[5, '5 min'], [8, '8 min'], [15, '15 min']]),
      h('p', { class: 'muted small', style: 'margin-top:8px' }, 'Se aplica desde la próxima sesión que empieces.'),

      h('h2', { id: 'rate-label' }, 'Velocidad de la voz'),
      choices('rate', [['normal', 'Normal'], ['slow', 'Lenta']]),
      h('p', { class: 'muted small', style: 'margin-top:8px' }, 'El test de nivel siempre usa velocidad normal.'),
      btn('Probar la voz', () => ctx.audio.play('sample', { rate: ctx.settings.rate }), 'secondary', { style: 'margin-top:12px' }),

      h('h2', {}, 'Datos'),
      h('p', { class: 'muted small' }, 'Tu progreso se guarda solo en este teléfono. Nada se envía a internet.'),
      btn('Reiniciar todo el progreso', reset, 'danger'),

      h('p', { class: 'muted small', style: 'margin-top:24px' }, `Versión de la app: ${version} · contenido v${ctx.content.version}`),
    ),
  );
  return () => ctx.audio.stop();
}
