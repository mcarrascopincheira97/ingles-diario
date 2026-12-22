import { h, btn } from '../dom.js';
import { restorePicker } from '../restore.js';

export async function render(root, ctx) {
  const active = await ctx.db.get('meta', 'activeTest');
  const problem = h('p', { class: 'bad', role: 'alert', hidden: true });
  const restore = restorePicker(ctx, (text) => {
    problem.textContent = text;
    problem.hidden = false;
  });
  root.append(
    h('div', { class: 'screen-body' },
      h('span', { class: 'eyebrow', style: 'margin-top:28px' }, 'Test de nivel'),
      h('h1', { tabindex: -1 }, 'Inglés Diario'),
      h('p', {}, 'Primero vamos a estimar tu nivel con un test que se adapta a tus respuestas.'),
      h('ul', { class: 'plain' },
        h('li', {}, 'Dura como máximo 15 minutos o 40 preguntas.'),
        h('li', {}, 'Mide vocabulario, gramática, lectura y escucha.'),
        h('li', {}, 'Si no sabes una respuesta, toca «No lo sé». Es mejor que adivinar.'),
        h('li', {}, 'Al final marcarás qué puedes hacer al hablar y al escribir.'),
        h('li', {}, 'Si sales, tu avance queda guardado.'),
      ),
      h('p', { class: 'notice' }, 'Algunas preguntas tienen audio. Sube el volumen o usa audífonos.'),
      problem,
      restore,
    ),
    h('div', { class: 'actions' },
      btn('Ya tengo un respaldo', () => restore.click(), 'text'),
      btn(active ? 'Continuar el test' : 'Empezar el test de nivel', () => ctx.go(active?.phase === 'selfassess' ? 'selfassess' : 'test')),
    ),
  );
}
