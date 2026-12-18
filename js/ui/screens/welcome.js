import { h, btn } from '../dom.js';

export async function render(root, ctx) {
  const active = await ctx.db.get('meta', 'activeTest');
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
      h('p', { class: 'notice' }, 'Activa el sonido: sube el volumen y revisa el interruptor de silencio del iPhone. Las preguntas de escucha usan la voz del teléfono.'),
    ),
    h('div', { class: 'actions' },
      btn(active ? 'Continuar el test' : 'Empezar el test de nivel', () => ctx.go(active?.phase === 'selfassess' ? 'selfassess' : 'test')),
    ),
  );
}
