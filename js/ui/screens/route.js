// Ruta: unidades disponibles y en cuál vas.
import { h } from '../dom.js';
import { currentUnit } from '../../core/session.js';

export async function render(root, ctx) {
  const { units } = ctx.content.index;
  const states = new Map((await ctx.db.getAll('units')).map((u) => [u.id, u]));
  const now = currentUnit(units, states);
  root.append(
    h('div', { class: 'screen-body' },
      h('h1', { tabindex: -1 }, 'Ruta'),
      units.map((u, i) => {
        const st = states.get(u.id);
        const total = u.lessons.length * 2;
        const part = Math.min(st?.part ?? 0, total);
        const status = st?.status === 'passed' ? `Aprobada con ${st.score}%` : u === now ? (part >= total ? 'Falta el control' : `En curso · ${Math.round((part / total) * 100)}%`) : 'Por empezar';
        return h('div', { class: 'card' },
          h('span', { class: 'eyebrow' }, `Unidad ${i + 1} · ${u.level}`),
          h('h2', { style: 'margin:4px 0 6px' }, u.title),
          h('p', { class: 'muted small' }, status),
          u === now ? h('ul', { class: 'plain', style: 'margin:0' }, u.objectives.map((o) => h('li', {}, o))) : null);
      }),
    ),
  );
}
