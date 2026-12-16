// Pantalla del test de nivel adaptativo.

import { h, en, btn, announce } from '../dom.js';
import { createPlacement, currentItem, submitAnswer, RULES } from '../../core/placement.js';
import { SKILL_NAMES_ES } from '../../core/constants.js';

const MAX_PLAYS = 2;

const INSTRUCTIONS = {
  vocabulary: 'Elige la palabra correcta.',
  grammar: 'Elige la opción correcta.',
  reading: 'Lee el texto y responde.',
  listening: 'Escucha y responde. Puedes escuchar 2 veces como máximo.',
};

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function render(root, ctx) {
  const bank = ctx.content.placement;
  let active = await ctx.db.get('meta', 'activeTest');
  if (active?.phase === 'selfassess') return ctx.go('selfassess');
  if (!active) {
    const [last] = await ctx.tests();
    active = {
      phase: 'test',
      engine: createPlacement(bank, { excludeIds: last?.usedIds ?? [], seed: Date.now() }),
    };
    await ctx.db.put('meta', active, 'activeTest');
  }
  const st = active.engine;
  const save = () => ctx.db.put('meta', active, 'activeTest');

  async function exit() {
    if (!confirm('¿Salir del test? Tu avance queda guardado y puedes continuar después.')) return;
    const tests = await ctx.tests();
    ctx.go(tests.length ? 'home' : 'welcome');
  }

  async function show() {
    ctx.tts.stop();
    const item = currentItem(st, bank);
    if (!item) {
      active.phase = 'selfassess';
      active.sa = { skillIdx: 0, levelIdx: 0, checks: { speaking: {}, writing: {} } };
      await save();
      return ctx.go('selfassess');
    }

    const n = st.results.length + 1;
    let selected = null;
    let plays = 0;
    const shownAt = performance.now();

    const confirmBtn = btn('Confirmar', () => answer(false), 'primary', { disabled: true });
    const optionButtons = shuffled(item.options).map((opt) => {
      const b = h('button', { type: 'button', class: 'option', lang: 'en', 'aria-pressed': 'false' }, opt);
      b.addEventListener('click', () => {
        selected = opt;
        for (const o of optionButtons) o.setAttribute('aria-pressed', String(o === b));
        confirmBtn.disabled = false;
      });
      return b;
    });

    let answered = false;
    async function answer(dontKnow) {
      if (answered) return; // evita doble toque
      answered = true;
      confirmBtn.disabled = true;
      submitAnswer(st, bank, {
        correct: !dontKnow && selected === item.answer,
        dontKnow,
        chosen: dontKnow ? null : selected,
        ms: performance.now() - shownAt,
      });
      await save();
      show();
    }

    let audioBlock = null;
    if (item.skill === 'listening') {
      const playBtn = btn(`▶ Escuchar (quedan ${MAX_PLAYS})`, null, 'secondary');
      playBtn.addEventListener('click', async () => {
        if (plays >= MAX_PLAYS) return;
        plays++;
        playBtn.disabled = true;
        playBtn.textContent = 'Reproduciendo…';
        await ctx.tts.speak(item.audio, { rate: 'normal' });
        const left = MAX_PLAYS - plays;
        playBtn.textContent = left ? `▶ Escuchar otra vez (queda ${left})` : 'Ya escuchaste 2 veces';
        playBtn.disabled = left === 0;
      });
      audioBlock = h('div', { class: 'card' }, playBtn);
    }

    let passageBlock = null;
    if (item.passageId) {
      const p = ctx.content.passagesById.get(item.passageId);
      passageBlock = h('div', { class: 'card' }, en(p.text, 'p', { class: 'passage' }));
    }

    root.replaceChildren(
      h('div', { class: 'topbar' },
        h('h1', { tabindex: -1, style: 'font-size:21px;margin:0' }, `Pregunta ${n}`),
        h('span', { class: 'muted small grow' }, `de máx. ${RULES.maxItems}`),
        btn('Salir', exit, 'text', { class: 'btn btn-text btn-small' }),
      ),
      h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Avance del test', 'aria-valuemin': 0, 'aria-valuemax': RULES.maxItems, 'aria-valuenow': n - 1 },
        h('div', { style: `width:${((n - 1) / RULES.maxItems) * 100}%` }),
      ),
      h('div', { class: 'screen-body' },
        h('p', { style: 'margin-top:14px' }, h('span', { class: 'tag' }, SKILL_NAMES_ES[item.skill])),
        h('p', { class: 'muted small' }, INSTRUCTIONS[item.skill]),
        passageBlock,
        audioBlock,
        en(item.prompt, 'p', { class: 'prompt' }),
        h('div', { class: 'options', role: 'group', 'aria-label': 'Opciones' }, optionButtons),
      ),
      h('div', { class: 'actions' }, btn('No lo sé', () => answer(true), 'text'), confirmBtn),
    );
    window.scrollTo(0, 0);
    root.querySelector('h1').focus();
    announce(`Pregunta ${n}`);
  }

  await show();
  return () => ctx.tts.stop();
}
