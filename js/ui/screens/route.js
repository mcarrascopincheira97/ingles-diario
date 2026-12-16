import { h } from '../dom.js';

export function render(root) {
  root.append(
    h('div', { class: 'screen-body' },
      h('h1', { tabindex: -1 }, 'Ruta'),
      h('p', { class: 'muted' }, 'La ruta de A1 a C1 se arma con el resultado de tu test y llega en la etapa (c).'),
    ),
  );
}
