// Reproduce los audios en inglés pregrabados (carpeta audio/).
//
// Reglas de iOS que este módulo respeta:
// - play() debe llamarse en el mismo instante del toque. Por eso cada audio se
//   carga en memoria antes (preload), al mostrar la pregunta.
// - Safari falla si el service worker le entrega el audio directamente (pide el
//   archivo por partes). Por eso se descarga completo y se usa desde memoria.
// - Si el audio no empieza, play() lo informa (started: false) para no contar
//   una escucha que no sonó.

const RATES = { normal: 1, slow: 0.75 };
const START_TIMEOUT = 5000;

let files = {}; // id → nombre de archivo
let current = null; // { id, url, ready }
let el = null;
let finishCurrent = null;

export function init(index) {
  files = index;
  el = new Audio();
  el.preload = 'auto';
  el.preservesPitch = true;
  el.webkitPreservesPitch = true;
}

// Deja un audio listo en memoria. Solo se guarda uno a la vez.
export function preload(id) {
  if (current?.id === id) return current.ready;
  stop();
  if (current?.url) URL.revokeObjectURL(current.url);
  const slot = { id, url: null, ready: null };
  current = slot;
  slot.ready = (async () => {
    try {
      if (!files[id]) throw new Error(`Sin audio para ${id}`);
      const res = await fetch(`audio/${files[id]}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const url = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: 'audio/mpeg' }));
      if (current !== slot) return URL.revokeObjectURL(url);
      slot.url = url;
      el.src = url;
      el.load();
    } catch (e) {
      console.warn('Audio no disponible:', e);
      if (current === slot) current = null; // el próximo toque lo intenta de nuevo
    }
  })();
  return slot.ready;
}

// Devuelve una promesa con { started } cuando termina.
export function play(id, { rate = 'normal' } = {}) {
  stop();
  if (current?.id === id && current.url) return start(rate); // sin esperas: dentro del toque
  const loading = preload(id);
  const slot = current;
  return loading.then(() => (current === slot && slot?.url ? start(rate) : { started: false }));
}

function start(rate) {
  return new Promise((resolve) => {
    let started = false;
    const events = new AbortController();
    const finish = () => {
      if (finishCurrent !== finish) return;
      finishCurrent = null;
      events.abort();
      clearTimeout(timer);
      el.pause();
      resolve({ started });
    };
    finishCurrent = finish;
    const on = (name, fn) => el.addEventListener(name, fn, { signal: events.signal });
    on('timeupdate', () => {
      if (el.currentTime > 0) {
        started = true;
        clearTimeout(timer);
      }
    });
    on('ended', () => {
      started = true;
      finish();
    });
    on('error', finish);
    // Una llamada u otra app puede pausar el audio: se libera el botón.
    // (el.paused descarta avisos atrasados de una pausa anterior.)
    on('pause', () => el.paused && !el.ended && finish());
    const timer = setTimeout(finish, START_TIMEOUT);

    el.currentTime = 0;
    el.defaultPlaybackRate = RATES[rate] ?? 1;
    el.playbackRate = RATES[rate] ?? 1;
    el.play().catch(finish);
  });
}

export function stop() {
  finishCurrent?.();
}
