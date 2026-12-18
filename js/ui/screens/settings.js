// Ajustes. En esta etapa: velocidad de voz y reinicio del progreso.
// Duración, % de trabajo y respaldo llegan en las etapas (b) y (d).

import { h, btn } from '../dom.js';
import { DEFAULT_SETTINGS } from '../../db.js';

export async function render(root, ctx) {
  const rateButtons = [
    ['normal', 'Normal'],
    ['slow', 'Lenta'],
  ].map(([value, label]) => {
    const b = h('button', { type: 'button', class: 'option center', 'aria-pressed': String(ctx.settings.rate === value) }, label);
    b.addEventListener('click', async () => {
      await ctx.saveSettings({ rate: value });
      rateButtons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    });
    return b;
  });

  const SAMPLE = 'Good morning. The safety meeting starts at seven.';

  // Lista de voces en inglés de EE. UU. del teléfono; tocar una la elige y la prueba.
  const voiceList = h('div', { class: 'options', role: 'radiogroup', 'aria-labelledby': 'voice-label' });
  const voiceInfo = h('p', { class: 'muted small', style: 'margin-top:10px' });
  function drawVoices() {
    if (!ctx.tts.supported) {
      voiceInfo.textContent = 'Este navegador no tiene síntesis de voz.';
      return;
    }
    const list = ctx.tts.listVoices();
    if (!list.length) {
      voiceInfo.textContent = 'Buscando voces en inglés… Si no aparece ninguna, cierra la app y ábrela de nuevo.';
      voiceList.replaceChildren();
      return;
    }
    const current = ctx.settings.voice && list.some((v) => v.uri === ctx.settings.voice) ? ctx.settings.voice : list[0].uri;
    voiceInfo.textContent = 'Toca una voz para elegirla y escucharla.';
    voiceList.replaceChildren(
      ...list.slice(0, 8).map((v) => {
        const b = h('button', { type: 'button', class: 'option voice', role: 'radio', 'aria-checked': String(v.uri === current) },
          h('span', {}, v.name),
          v.quality ? h('span', { class: `voice-q${v.quality === 'robótica' ? ' dim' : ''}` }, v.quality) : null,
        );
        b.addEventListener('click', () => {
          ctx.tts.setPreferredVoice(v.uri);
          ctx.tts.speak(SAMPLE, { rate: ctx.settings.rate }); // dentro del toque
          for (const o of voiceList.children) o.setAttribute('aria-checked', String(o === b));
          ctx.saveSettings({ voice: v.uri });
        });
        return b;
      }),
    );
  }
  drawVoices();
  const offVoices = ctx.tts.supported ? ctx.tts.onVoicesChanged(drawVoices) : () => {};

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

      h('h2', { id: 'voice-label' }, 'Voz'),
      voiceInfo,
      voiceList,
      h('p', { class: 'muted small', style: 'margin-top:12px' }, 'Para una voz más natural: en el iPhone ve a Ajustes → Accesibilidad → Contenido leído → Voces → Inglés, descarga una voz de Estados Unidos «mejorada» (por ejemplo Ava o Evan) y luego cierra y abre esta app. Si no aparece en la lista, es que iOS no la ofrece a las apps web.'),

      h('h2', { id: 'rate-label' }, 'Velocidad de la voz'),
      h('div', { class: 'segmented', role: 'group', 'aria-labelledby': 'rate-label' }, rateButtons),
      h('p', { class: 'muted small', style: 'margin-top:8px' }, 'El test de nivel siempre usa velocidad normal.'),
      btn('Probar la voz', () => ctx.tts.speak(SAMPLE, { rate: ctx.settings.rate }), 'secondary', { style: 'margin-top:12px' }),

      h('h2', {}, 'Datos'),
      h('p', { class: 'muted small' }, 'Tu progreso se guarda solo en este teléfono. Nada se envía a internet.'),
      btn('Reiniciar todo el progreso', reset, 'danger'),

      h('p', { class: 'muted small', style: 'margin-top:24px' }, `Versión de la app: ${version} · contenido v${ctx.content.version}`),
    ),
  );
  return offVoices;
}
