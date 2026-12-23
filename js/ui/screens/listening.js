// Modo escucha manos libres: inglés → pausa → español → inglés.
import { h, en, btn } from '../dom.js';
import { dayNumber } from '../../core/dates.js';
import { listeningPool, buildTrack, markAt } from '../../core/listening.js';

const RATE = { normal: 1, slow: 0.75 };

export async function render(root, ctx) {
  const [unitStates, cards] = await Promise.all([ctx.db.getAll('units'), ctx.db.getAll('cards')]);
  const pool = listeningPool({ index: ctx.content.index, states: new Map(unitStates.map((u) => [u.id, u])), cards, work: ctx.settings.work });
  const rate = RATE[ctx.settings.rate] ?? 1;
  const startedAt = Date.now();
  const player = new Audio();
  player.preservesPitch = true;
  player.webkitPreservesPitch = true;

  let minutes = 10;
  let track = null;
  let url = null;
  let sounds = null;
  let build = 0;
  let lock = null;
  let left = false;
  let saved = 0;

  const release = () => {
    lock?.release().catch(() => {});
    lock = null;
  };
  // Mantiene la pantalla encendida: si se apaga, iOS corta el audio.
  async function keepAwake() {
    if (lock || left || player.paused || document.visibilityState !== 'visible') return;
    try {
      const got = await navigator.wakeLock.request('screen');
      if (left || player.paused) return got.release();
      lock = got;
      got.addEventListener('release', () => lock === got && (lock = null));
    } catch {
      note.hidden = false;
    }
  }

  // Guarda los minutos escuchados a medida que avanzan, por si cierras la app.
  async function saveMinutes(value) {
    if (value <= saved) return;
    saved = value;
    const list = ((await ctx.db.get('meta', 'listening')) ?? []).filter((x) => x.startedAt !== startedAt);
    await ctx.db.put('meta', [...list, { startedAt, day: dayNumber(startedAt), minutes: value }], 'listening');
  }

  async function loadSounds() {
    const files = ctx.content.audio;
    const ids = pool.flatMap((p) => [p.id, `${p.id}-es`]).filter((id) => files[id]);
    const got = await Promise.all(
      ids.map(async (id) => {
        try {
          const res = await fetch(`audio/${files[id]}`);
          return res.ok ? [id, new Uint8Array(await res.arrayBuffer())] : null;
        } catch {
          return null;
        }
      }),
    );
    return new Map(got.filter(Boolean));
  }

  // El audio completo queda listo antes del toque: iOS exige que suene en ese instante.
  async function prepare() {
    const mine = ++build;
    startBtn.disabled = true;
    startBtn.textContent = 'Preparando…';
    sounds ??= await loadSounds();
    if (mine !== build || left) return;
    track = buildTrack({ pool, sounds, minutes: minutes * rate, seed: Date.now() });
    if (!track.marks.length) {
      startBtn.textContent = 'Audio no disponible';
      problem.hidden = false;
      return;
    }
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob(track.parts, { type: 'audio/mpeg' }));
    track.parts = null;
    player.src = url;
    player.load();
    startBtn.disabled = false;
    startBtn.textContent = 'Empezar';
  }

  // ---------- Elegir duración ----------
  const choices = [10, 20, 30].map((m) => {
    const b = h('button', { type: 'button', class: 'option center', 'aria-pressed': String(m === minutes) }, `${m} min`);
    b.addEventListener('click', () => {
      if (m === minutes) return;
      minutes = m;
      choices.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      prepare();
    });
    return b;
  });
  const startBtn = btn('Preparando…', begin);
  const problem = h('p', { class: 'bad', role: 'alert', hidden: true }, 'No se encontraron los audios. Conéctate a internet, abre la app un momento y vuelve a intentarlo.');
  const back = () => ctx.go('home');

  // ---------- Reproducción ----------
  const enText = en('', 'p', { class: 'word-en' });
  const esText = h('p', { class: 'word-es' });
  const remaining = h('p', { class: 'muted small', style: 'text-align:center' });
  const bar = h('div', {});
  const note = h('p', { class: 'muted small', hidden: true }, 'Tu teléfono no permitió mantener la pantalla encendida. Si se apaga, el audio se detiene.');
  const toggle = btn('Pausar', () => (player.paused ? player.play().catch(() => {}) : player.pause()));
  let shown = null;

  function update() {
    const mark = markAt(track.marks, player.currentTime);
    if (mark !== shown) {
      shown = mark;
      enText.textContent = mark.item.en;
      esText.textContent = mark.stage === 'en' ? '' : mark.item.es;
    }
    const leftMin = Math.max(1, Math.round((track.duration - player.currentTime) / rate / 60));
    remaining.textContent = `${leftMin === 1 ? 'Queda' : 'Quedan'} ${leftMin} min`;
    bar.style.width = `${Math.min(100, (player.currentTime / track.duration) * 100)}%`;
    saveMinutes(Math.floor(player.currentTime / rate / 60));
  }

  function begin() {
    player.defaultPlaybackRate = rate;
    player.playbackRate = rate;
    player.play().catch(() => {
      toggle.textContent = 'Seguir';
    });
    update();
    root.replaceChildren(
      h('div', { class: 'screen-body' },
        h('div', { class: 'topbar' }, h('h1', { tabindex: -1, class: 'grow' }, 'Modo escucha'), btn('Salir', back, 'text', { class: 'btn btn-text btn-small' })),
        h('div', { class: 'progress', 'aria-hidden': 'true' }, bar),
        h('div', { class: 'now' }, enText, esText),
        remaining,
        note),
      h('div', { class: 'actions' }, toggle),
    );
    root.querySelector('h1').focus();
  }

  function finished() {
    release();
    saveMinutes(minutes);
    root.replaceChildren(
      h('div', { class: 'screen-body' },
        h('h1', { tabindex: -1 }, 'Práctica terminada'),
        h('p', {}, `Escuchaste ${minutes} minutos. Ya se sumaron a tu progreso.`)),
      h('div', { class: 'actions' }, btn('Volver al inicio', back)),
    );
    root.querySelector('h1').focus();
  }

  player.addEventListener('timeupdate', () => !left && shown && update());
  player.addEventListener('play', () => {
    toggle.textContent = 'Pausar';
    keepAwake();
  });
  player.addEventListener('pause', () => {
    toggle.textContent = 'Seguir';
    release();
  });
  player.addEventListener('ended', () => !left && finished());
  document.addEventListener('visibilitychange', keepAwake);

  root.append(
    h('div', { class: 'screen-body' },
      h('div', { class: 'topbar' }, h('h1', { tabindex: -1, class: 'grow' }, 'Modo escucha'), btn('Salir', back, 'text', { class: 'btn btn-text btn-small' })),
      h('p', {}, 'Oirás cada frase en inglés, una pausa para pensar qué significa, la traducción y otra vez el inglés.'),
      h('h2', { id: 'minutes-label' }, 'Duración'),
      h('div', { class: 'segmented', role: 'group', 'aria-labelledby': 'minutes-label' }, choices),
      h('p', { class: 'muted small', style: 'margin-top:16px' }, 'Deja esta app abierta. La pantalla se mantiene encendida, y si bloqueas el teléfono o cambias de app el audio puede detenerse.'),
      problem),
    h('div', { class: 'actions' }, startBtn),
  );
  prepare();

  return () => {
    left = true;
    document.removeEventListener('visibilitychange', keepAwake);
    player.pause();
    release();
    player.removeAttribute('src');
    player.load();
    if (url) URL.revokeObjectURL(url);
  };
}
