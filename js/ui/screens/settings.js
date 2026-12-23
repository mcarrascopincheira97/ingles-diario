// Ajustes: duración, velocidad de voz, recordatorio, respaldo y reinicio del progreso.

import { h, btn, announce, formatDate } from '../dom.js';
import { makeBackup, backupName } from '../../core/backup.js';
import { restorePicker } from '../restore.js';
import { WORK_CHOICES } from '../../core/route.js';
import { DEFAULT_SETTINGS } from '../../db.js';

export async function render(root, ctx) {
  // Grupo de botones donde solo uno queda elegido.
  function choices(key, options) {
    const buttons = options.map(([value, label]) => {
      const b = h('button', { type: 'button', class: 'option center', 'aria-pressed': String(ctx.settings[key] === value) }, label);
      b.addEventListener('click', async () => {
        await ctx.saveSettings({ [key]: value });
        prepareBackup();
        buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      });
      return b;
    });
    return h('div', { class: 'segmented', role: 'group', 'aria-labelledby': `${key}-label` }, buttons);
  }

  ctx.audio.preload('sample');

  // ---------- Respaldo ----------
  // El archivo se prepara antes: iOS exige que «Compartir» se abra en el instante del toque.
  let backup = null;
  async function prepareBackup() {
    const now = Date.now();
    const text = JSON.stringify(makeBackup(await ctx.db.dumpAll(), now));
    backup = new File([text], backupName(now), { type: 'application/json' });
  }
  await prepareBackup();

  const status = h('p', { class: 'small', hidden: true, style: 'margin-top:12px' });
  function say(text, ok = true) {
    status.hidden = false;
    status.className = `small ${ok ? 'ok' : 'bad'}`;
    status.textContent = text;
    announce(text);
  }

  async function exportBackup() {
    if (navigator.canShare?.({ files: [backup] })) {
      try {
        await navigator.share({ files: [backup] });
        say('Listo. Comprueba que el archivo quedó en la app Archivos.');
      } catch (e) {
        if (e.name !== 'AbortError') say('No se pudo abrir el menú para guardar. Inténtalo de nuevo.', false);
      }
      return;
    }
    const url = URL.createObjectURL(backup);
    h('a', { href: url, download: backup.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say('Se descargó el archivo de respaldo.');
  }

  const restore = restorePicker(ctx, say);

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

      h('h2', { id: 'work-label' }, 'Contenido de trabajo'),
      choices('work', WORK_CHOICES.map((n) => [n, `${n}%`])),
      h('p', { class: 'muted small', style: 'margin-top:8px' }, 'El resto es inglés general. Se aplica desde la próxima lección que empieces y es aproximado.'),

      h('h2', { id: 'rate-label' }, 'Velocidad de la voz'),
      choices('rate', [['normal', 'Normal'], ['slow', 'Lenta']]),
      h('p', { class: 'muted small', style: 'margin-top:8px' }, 'El test de nivel siempre usa velocidad normal.'),
      btn('Probar la voz', () => ctx.audio.play('sample', { rate: ctx.settings.rate }), 'secondary', { style: 'margin-top:12px' }),

      h('h2', {}, 'Recordatorio diario'),
      h('p', { class: 'muted small' }, 'Esta app no envía avisos. La app Atajos del iPhone puede hacerlo por ti.'),
      h('details', {},
        h('summary', {}, 'Ver los pasos'),
        h('ol', { class: 'steps' },
          h('li', {}, 'Abre la app Atajos y toca «Automatización».'),
          h('li', {}, 'Toca + y elige «Hora del día».'),
          h('li', {}, 'Elige la hora, «Diariamente» y «Ejecutar inmediatamente». Toca «Siguiente».'),
          h('li', {}, 'Crea una automatización vacía, agrega la acción «Mostrar notificación» y escribe «Hora de practicar inglés».'),
          h('li', {}, 'Guarda. Cuando llegue el aviso, abre Inglés Diario desde su ícono.')),
        h('p', { class: 'muted small' }, 'Los nombres pueden variar un poco según tu versión de iOS. No uses la acción «Abrir URL»: abre Safari, y ahí no está tu progreso.')),

      h('h2', {}, 'Respaldo'),
      h('p', { class: 'muted small' }, 'Guarda una copia de tu progreso en la app Archivos. Si borras la app o cambias de teléfono, la recuperas desde ahí.'),
      btn('Guardar respaldo', exportBackup, 'secondary', { style: 'margin-bottom:8px' }),
      btn('Restaurar respaldo', () => restore.click(), 'secondary'),
      restore,
      status,

      h('h2', {}, 'Datos'),
      h('p', { class: 'muted small' }, 'Tu progreso se guarda solo en este teléfono. Nada se envía a internet.'),
      btn('Reiniciar todo el progreso', reset, 'danger'),

      h('p', { class: 'muted small', style: 'margin-top:24px' }, `Versión de la app: ${version} · contenido v${ctx.content.version}`),
    ),
  );
  return () => ctx.audio.stop();
}
