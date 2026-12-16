// Autoevaluación de expresión oral y escrita con descriptores "puedo...".
// Avanza por niveles y se detiene en el primero donde marcas menos de 2 de 3.

import { h, btn, announce } from '../dom.js';
import { LEVELS } from '../../core/constants.js';
import { buildResult, selfAssessLevel } from '../../core/level.js';

const SKILLS = ['speaking', 'writing'];

export async function render(root, ctx) {
  const active = await ctx.db.get('meta', 'activeTest');
  if (!active) return ctx.go('home');
  if (active.phase !== 'selfassess') return ctx.go('test');
  const sa = active.sa;
  const save = () => ctx.db.put('meta', active, 'activeTest');

  async function finish() {
    const st = active.engine;
    const selfAssessed = {
      speaking: selfAssessLevel(sa.checks.speaking),
      writing: selfAssessLevel(sa.checks.writing),
    };
    const result = buildResult({ results: st.results, reason: st.reason, selfAssessed });
    const id = Date.now();
    await ctx.db.put('tests', {
      id,
      date: id,
      result,
      reason: st.reason,
      usedIds: st.usedIds,
      results: st.results,
      selfChecks: sa.checks,
      contentVersion: ctx.content.version,
    });
    await ctx.db.del('meta', 'activeTest');
    ctx.go('result', { testId: id });
  }

  function show() {
    const skill = SKILLS[sa.skillIdx];
    const level = LEVELS[sa.levelIdx];
    const section = ctx.content.selfassess[skill];
    const checks = (sa.checks[skill][level] ||= [false, false, false]);

    const items = section.levels[level].map((text, i) => {
      const b = h('button', { type: 'button', class: 'option check', role: 'checkbox', 'aria-checked': String(checks[i]) },
        h('span', { class: 'box', 'aria-hidden': 'true' }, checks[i] ? '✓' : ''),
        h('span', {}, text),
      );
      b.addEventListener('click', () => {
        checks[i] = !checks[i];
        b.setAttribute('aria-checked', String(checks[i]));
        b.querySelector('.box').textContent = checks[i] ? '✓' : '';
      });
      return b;
    });

    let busy = false;
    async function next() {
      if (busy) return; // evita doble toque
      busy = true;
      const count = checks.filter(Boolean).length;
      if (count >= 2 && sa.levelIdx < LEVELS.length - 1) {
        sa.levelIdx++;
      } else {
        sa.skillIdx++;
        sa.levelIdx = 0;
      }
      await save();
      if (sa.skillIdx >= SKILLS.length) return finish();
      show();
    }

    root.replaceChildren(
      h('div', { class: 'screen-body' },
        h('h1', { tabindex: -1 }, `Autoevaluación: ${section.title}`),
        h('p', { class: 'muted' }, 'Esto no se mide en el test: marca lo que hoy puedes hacer en inglés. Sé realista, solo sirve para orientar tu práctica.'),
        h('p', {}, h('span', { class: 'tag' }, `${section.title} · grupo ${sa.levelIdx + 1} de ${LEVELS.length}`)),
        h('div', { class: 'options' }, items),
      ),
      h('div', { class: 'actions' }, btn('Siguiente', next)),
    );
    window.scrollTo(0, 0);
    root.querySelector('h1').focus();
    announce(`${section.title}, grupo ${sa.levelIdx + 1}`);
  }

  show();
}
