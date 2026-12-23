// Sesión de práctica: muestra los pasos del plan, corrige y guarda el avance.
// Todo se guarda tras cada paso, así que puedes salir y continuar el mismo día.
import { h, en, btn, announce } from '../dom.js';
import { dayNumber } from '../../core/dates.js';
import { planSession, finishSession, cardAfter } from '../../core/session.js';
import { check, solution, plain } from '../../core/exercise.js';

const STEP_CAP_MS = 2 * 60 * 1000; // una pausa larga no cuenta como práctica
const LABELS = { review: 'Repaso', new: 'Palabra nueva', listening: 'Escucha', quiz: 'Pregunta', extra: 'Práctica extra', control: 'Control de unidad', retry: 'Otra vez' };
const ASK = {
  mcq: 'Elige la opción correcta.',
  listen: 'Escucha y responde.',
  cloze: 'Escribe lo que falta.',
  order: 'Toca las palabras en orden.',
  translate: 'Escribe la frase en inglés.',
  dictation: 'Escucha y escribe la frase en inglés.',
};
const KIND_TITLE = { daily: 'Sesión de hoy', return: 'Sesión de regreso', review: 'Repaso', reinforce: 'Refuerzo', control: 'Control de unidad' };

async function loadOrPlan(ctx) {
  const today = dayNumber();
  const saved = await ctx.db.get('meta', 'activeSession');
  if (saved && saved.plan.day === today) return saved;
  const [units, cards, sessions] = await Promise.all(['units', 'cards', 'sessions'].map((s) => ctx.db.getAll(s)));
  const plan = planSession({
    index: ctx.content.index,
    states: new Map(units.map((u) => [u.id, u])),
    cards, sessions, today,
    duration: ctx.settings.duration,
    work: ctx.settings.work,
    seed: Date.now(),
  });
  const active = { plan, i: 0, results: [], speak: [], ms: 0 };
  await ctx.db.put('meta', active, 'activeSession');
  return active;
}

export async function render(root, ctx) {
  const active = await loadOrPlan(ctx);
  const { plan } = active;
  const index = ctx.content.index;
  const cards = new Map((await ctx.db.getAll('cards')).map((c) => [c.id, c]));
  const save = () => ctx.db.put('meta', active, 'activeSession');
  let shownAt = 0;

  function exit() {
    if (confirm('¿Salir de la sesión? Tu avance queda guardado y puedes continuar hoy.')) ctx.go('home');
  }

  // Botones de audio: velocidad de Ajustes y la opción lenta.
  function audioRow(id, label = 'Escuchar') {
    ctx.audio.preload(id);
    const msg = h('p', { class: 'muted small', role: 'status' });
    const play = async (rate) => {
      msg.textContent = '';
      const { started } = await ctx.audio.play(id, { rate });
      if (!started && msg.isConnected) msg.textContent = 'No sonó. Sube el volumen y vuelve a tocar.';
    };
    return h('div', {},
      h('div', { class: 'audio-row' },
        btn(label, () => play(ctx.settings.rate), 'secondary', { class: 'btn btn-secondary btn-audio' }),
        btn('Más lento', () => play('slow'), 'text')),
      msg);
  }

  function screen(label, body, actions) {
    const total = plan.steps.length;
    root.replaceChildren(
      h('div', { class: 'topbar' },
        h('h1', { tabindex: -1 }, KIND_TITLE[plan.kind]),
        h('span', { class: 'grow' }),
        btn('Salir', exit, 'text', { class: 'btn btn-text btn-small' })),
      h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Avance de la sesión', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': active.i },
        h('div', { style: `width:${(active.i / total) * 100}%` })),
      h('div', { class: 'screen-body' }, h('p', { style: 'margin-top:14px' }, h('span', { class: 'tag' }, label)), body),
      h('div', { class: 'actions' }, actions),
    );
    window.scrollTo(0, 0);
    root.querySelector('h1').focus({ preventScroll: true });
    shownAt = performance.now();
  }

  const elapsed = () => Math.min(performance.now() - shownAt, STEP_CAP_MS);

  let moving = false;
  async function next() {
    if (moving) return; // evita doble toque
    moving = true;
    active.i++;
    await save();
    moving = false;
    show();
  }
  const timed = (fn) => () => {
    active.ms += elapsed();
    fn?.();
    return next();
  };

  function showWord({ wordId }) {
    const w = index.words.get(wordId);
    const [before, form, after] = w.example.en.split(/[{}]/);
    screen('Palabra nueva', [
      en(w.en, 'p', { class: 'word-en' }),
      h('p', { class: 'word-es' }, w.es),
      h('div', { class: 'card' },
        h('p', { class: 'example', lang: 'en' }, before, h('mark', {}, form), after),
        h('p', { class: 'muted', style: 'margin:0' }, w.example.es)),
      audioRow(w.id, 'Escuchar la frase'),
    ], btn('Entendido', timed()));
  }

  function showTip({ tip }) {
    screen('Gramática', [
      h('h2', { style: 'margin-top:10px' }, tip.title),
      h('p', {}, tip.text),
      tip.examples.map((e) => h('div', { class: 'card' }, en(e.en, 'p', { class: 'example' }), h('p', { class: 'muted', style: 'margin:0' }, e.es))),
    ], btn('Entendido', timed()));
  }

  function showSpeak(step) {
    const rate = (value) => timed(() => active.speak.push({ id: step.id, value }));
    screen('Hablar', [
      h('p', { class: 'muted small' }, 'Escucha, repite en voz alta y evalúa cómo te salió. No se graba nada.'),
      en(step.en, 'p', { class: 'word-en', style: 'font-size:28px' }),
      h('p', { class: 'word-es' }, step.es),
      audioRow(step.id),
    ], [
      h('p', { class: 'muted small center', style: 'margin:0' }, '¿Cómo te salió?'),
      h('div', { class: 'btn-row' },
        btn('Me costó', rate(1), 'secondary'),
        btn('Regular', rate(2), 'secondary'),
        btn('Bien', rate(3), 'secondary')),
    ]);
  }

  function showExercise(step) {
    const { ex } = step;
    let value = null;
    let answered = false;
    const checkBtn = btn('Comprobar', () => submit(value), 'primary', { disabled: true });
    const dontKnow = btn('No lo sé', () => submit(null), 'text');
    const set = (v) => {
      value = v;
      checkBtn.disabled = !v?.trim();
    };
    let input;
    let lock;

    if (ex.options) {
      const buttons = ex.options.map((opt) => {
        const b = h('button', { type: 'button', class: 'option', lang: ex.optionsLang ?? 'en', 'aria-pressed': 'false' }, opt);
        b.addEventListener('click', () => {
          set(opt);
          buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        });
        return b;
      });
      input = h('div', { class: 'options', role: 'group', 'aria-label': 'Opciones' }, buttons);
      lock = () => buttons.forEach((b) => {
        b.disabled = true;
        if (b.textContent === ex.answer) b.classList.add('is-right');
        else if (b.textContent === value) b.classList.add('is-wrong');
      });
    } else if (ex.type === 'order') {
      const picked = [];
      const line = h('div', { class: 'tokens line', role: 'group', 'aria-label': 'Tu frase' });
      const bank = h('div', { class: 'tokens', role: 'group', 'aria-label': 'Palabras disponibles' });
      const tokens = ex.tokens.map((t) => h('button', { type: 'button', class: 'token', lang: 'en' }, t));
      const draw = () => {
        line.replaceChildren(...picked);
        bank.replaceChildren(...tokens.filter((t) => !picked.includes(t)));
        set(picked.length === tokens.length ? picked.map((t) => t.textContent).join(' ') : null);
      };
      tokens.forEach((t) => t.addEventListener('click', () => {
        const at = picked.indexOf(t);
        if (at < 0) picked.push(t);
        else picked.splice(at, 1);
        draw();
      }));
      draw();
      input = h('div', {}, line, bank);
      lock = () => tokens.forEach((t) => (t.disabled = true));
    } else {
      const long = ex.type !== 'cloze';
      const field = h(long ? 'textarea' : 'input', {
        class: 'field', lang: 'en', rows: long ? 2 : null, type: long ? null : 'text', 'aria-label': 'Tu respuesta en inglés', placeholder: 'Escribe en inglés',
        autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done',
      });
      field.addEventListener('input', () => set(field.value));
      field.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (!checkBtn.disabled) submit(field.value);
      });
      input = field;
      lock = () => {
        field.disabled = true;
        field.blur();
      };
    }

    const needsAudio = ex.type === 'listen' || ex.type === 'dictation';
    const promptEs = ex.type === 'order' || ex.type === 'translate' ? ex.es : null;
    screen(LABELS[step.src], [
      h('p', { class: 'muted small' }, ex.ask ?? ASK[ex.type]),
      needsAudio ? audioRow(ex.audioId) : null,
      promptEs ? h('p', { class: 'prompt' }, promptEs) : null,
      ex.prompt ? h('p', { class: 'prompt', lang: ex.promptLang ?? 'en' }, ex.prompt) : null,
      ex.type === 'cloze' && ex.es ? h('p', { class: 'muted' }, ex.es) : null,
      ex.hint ? h('p', { class: 'muted small' }, ex.type === 'translate' ? ['Usa: ', en(ex.hint)] : `${ex.hint}.`) : null,
      input,
    ], [dontKnow, checkBtn]);

    async function submit(v) {
      if (answered) return;
      answered = true;
      const ms = elapsed();
      active.ms += ms;
      const { correct, typo } = check(ex, v);
      lock();
      ctx.audio.stop();

      if (step.src !== 'retry') {
        active.results.push({ id: ex.id, src: step.src, focus: ex.focus, correct, ms: Math.round(ms) });
        const upd = cardAfter({ step, answer: { correct, typo, ms }, cards, index, today: plan.day });
        if (upd) {
          cards.set(upd.card.id, upd.card);
          await ctx.db.put('cards', upd.card);
          await ctx.db.put('reviews', { cardId: upd.card.id, day: plan.day, grade: upd.grade, ms: Math.round(ms) });
        }
        // Lo que fallaste vuelve al final, una vez. En el control no.
        if (!correct && plan.kind !== 'control') plan.steps.push({ k: 'ex', src: 'retry', ex });
      }
      // Si cierras la app mirando la explicación, al volver sigues en el paso siguiente.
      active.i++;
      await save();
      active.i--;

      const title = correct ? (typo ? 'Correcto, revisa cómo se escribe' : 'Correcto') : 'Incorrecto';
      const showAnswer = !correct || typo;
      const go = btn('Continuar', next);
      root.querySelector('.actions').replaceChildren(
        h('div', { class: `feedback${correct ? '' : ' wrong'}` },
          h('p', { class: correct ? 'ok' : 'bad' }, h('strong', {}, title)),
          showAnswer ? h('p', {}, 'Respuesta: ', h('strong', { lang: ex.optionsLang ?? 'en' }, solution(ex))) : null,
          ex.type === 'listen' ? h('p', { class: 'small' }, 'Decía: ', en([].concat(ex.transcript).join(' — '))) : null,
          ex.explanation ? h('p', { class: 'small' }, ex.explanation) : null),
        go,
      );
      announce(`${title}. ${showAnswer ? solution(ex) : ''}`);
      go.focus({ preventScroll: true });
    }
  }

  async function finish() {
    const unit = index.units.find((u) => u.id === plan.unitId) ?? null;
    const state = unit ? await ctx.db.get('units', unit.id) : null;
    const { summary, state: nextState } = finishSession({ plan, results: active.results, state, unit });
    const minutes = Math.max(1, Math.round(active.ms / 60000));
    if (nextState) await ctx.db.put('units', nextState);
    await ctx.db.put('sessions', { ...summary, minutes, duration: plan.duration, date: Date.now(), unitId: plan.unitId, speak: active.speak });
    await ctx.db.del('meta', 'activeSession');

    const pct = summary.total ? Math.round((summary.correct / summary.total) * 100) : 0;
    let message = 'La app te traerá de vuelta estas palabras antes de que se te olviden.';
    let title = 'Listo por hoy';
    if (plan.kind === 'control') {
      title = summary.passed ? 'Unidad aprobada' : 'Todavía no';
      message = summary.passed
        ? `Aprobaste «${unit.title}». En la próxima sesión sigues con lo que viene.`
        : 'Necesitas 80% para aprobar. La próxima sesión repasa justo lo que fallaste y después puedes repetir el control.';
    } else if (plan.kind === 'reinforce') message = 'Repasaste lo que falló en el control. En la próxima sesión puedes repetirlo.';

    root.replaceChildren(
      h('div', { class: 'screen-body' },
        h('span', { class: 'eyebrow', style: 'margin-top:20px' }, KIND_TITLE[plan.kind]),
        h('h1', { tabindex: -1 }, title),
        h('div', { class: 'stats' },
          h('div', { class: 'stat' }, h('strong', {}, `${pct}%`), 'aciertos'),
          h('div', { class: 'stat' }, h('strong', {}, String(minutes)), 'min'),
          h('div', { class: 'stat' }, h('strong', {}, String(summary.newWords)), 'nuevas')),
        h('p', {}, message),
        summary.weak.length ? [h('h2', {}, 'Para reforzar'), h('ul', { class: 'plain' }, summary.weak.map((f) => h('li', {}, f)))] : null),
      h('div', { class: 'actions' }, btn('Volver al inicio', () => ctx.go('home'))),
    );
    window.scrollTo(0, 0);
    root.querySelector('h1').focus();
  }

  function show() {
    ctx.audio.stop();
    const step = plan.steps[active.i];
    if (!step) return finish();
    return { word: showWord, tip: showTip, speak: showSpeak, ex: showExercise }[step.k](step);
  }

  await show();
  return () => ctx.audio.stop();
}
