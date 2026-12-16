import { h } from '../dom.js';

export function render(root) {
  root.append(
    h('div', { class: 'screen-body' },
      h('h1', { tabindex: -1 }, 'Progreso'),
      h('p', { class: 'muted' }, 'Racha, minutos, palabras dominadas e historial de tests llegan en la etapa (c).'),
    ),
  );
}
