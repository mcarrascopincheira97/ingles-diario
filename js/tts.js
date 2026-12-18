// Voz en inglés con speechSynthesis (sin internet ni servidor).
//
// Reglas de iOS que este módulo respeta:
// - El audio solo parte si speak() se llama en el mismo instante del toque.
//   Por eso nada aquí espera (await) antes de hablar: las voces se cargan al abrir
//   la app y se guardan en memoria.
// - En la app instalada las voces a veces tardan en aparecer: se consultan varias veces.
// - cancel() seguido de inmediato por speak() a veces se traga el audio: si había algo
//   sonando, se espera un momento antes de hablar.
// - "onend" a veces no llega: hay un temporizador de respaldo.
// - Si el audio no empieza en 3 s, speak() lo informa (started: false) para no
//   contar una escucha que no sonó.

const RATES = { normal: 0.9, slow: 0.7 };
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|junior|ralph|kathy/i;
const ROBOTIC = /eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|fred/i;
const GOOD = /samantha|ava|allison|susan|tom|evan|nathan|zoe|joelle|noelle|aaron|nicky|siri/i;

export const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
const synth = supported ? window.speechSynthesis : null;

let voices = [];
let preferredURI = null;
let generation = 0;
const live = new Set(); // evita que iOS libere el utterance antes de terminar
const listeners = new Set();

function refreshVoices() {
  const v = synth.getVoices();
  if (v.length && v.length !== voices.length) {
    voices = v;
    listeners.forEach((fn) => fn());
  }
  return voices.length > 0;
}

// Se llama al abrir la app: empieza a cargar las voces.
export function init() {
  if (!supported) return;
  synth.addEventListener?.('voiceschanged', refreshVoices);
  let tries = 0;
  const timer = setInterval(() => {
    if (refreshVoices() || ++tries > 40) clearInterval(timer);
  }, 250);
  refreshVoices();
}

export function onVoicesChanged(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setPreferredVoice(uri) {
  preferredURI = uri || null;
}

function score(v) {
  const id = `${v.name} ${v.voiceURI}`;
  if (!/^en[-_]US/i.test(v.lang) || NOVELTY.test(id)) return -1;
  let s = 10;
  if (/premium/i.test(id)) s += 30;
  else if (/enhanced|mejorada/i.test(id)) s += 20;
  if (GOOD.test(id)) s += 10;
  if (ROBOTIC.test(id)) s -= 9;
  if (v.localService) s += 2;
  return s;
}

function quality(v) {
  const id = `${v.name} ${v.voiceURI}`;
  if (/premium/i.test(id)) return 'premium';
  if (/enhanced|mejorada/i.test(id)) return 'mejorada';
  if (ROBOTIC.test(id)) return 'robótica';
  return '';
}

// Voces en inglés de EE. UU. disponibles, de mejor a peor.
export function listVoices() {
  if (!supported) return [];
  refreshVoices();
  return voices
    .map((v) => [score(v), v])
    .filter(([s]) => s >= 0)
    .sort((a, b) => b[0] - a[0])
    .map(([, v]) => ({ uri: v.voiceURI, name: v.name, quality: quality(v) }));
}

function pick() {
  refreshVoices();
  const ranked = voices
    .map((v) => [score(v), v])
    .filter(([s]) => s >= 0)
    .sort((a, b) => b[0] - a[0])
    .map(([, v]) => v);
  const chosen = preferredURI && ranked.find((v) => v.voiceURI === preferredURI);
  const primary = chosen || ranked[0] || null;
  const secondary = ranked.find((v) => v !== primary && score(v) >= 20) || null;
  return { primary, secondary };
}

export function voiceName() {
  return pick().primary?.name ?? null;
}

// Lee un texto o un diálogo (arreglo de líneas, alternando dos voces si existen).
// Devuelve una promesa con { started } cuando termina.
export function speak(input, { rate = 'normal' } = {}) {
  if (!supported) return Promise.resolve({ started: false });
  const busy = synth.speaking || synth.pending;
  generation++;
  if (busy) synth.cancel();
  const gen = generation;
  const lines = (Array.isArray(input) ? input : [input]).filter(Boolean);
  const { primary, secondary } = pick();
  const r = RATES[rate] ?? RATES.normal;

  return new Promise((resolve) => {
    let started = false;
    let finished = false;
    let watchdog = null;
    let startTimer = null;
    const utterances = [];

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      clearTimeout(startTimer);
      utterances.forEach((u) => live.delete(u));
      resolve({ started });
    };

    const enqueue = () => {
      if (gen !== generation) return finish();
      lines.forEach((text, i) => {
        const second = i % 2 === 1;
        const u = new SpeechSynthesisUtterance(text);
        const voice = second && secondary ? secondary : primary;
        u.lang = voice?.lang || 'en-US';
        if (voice) u.voice = voice;
        u.rate = r;
        u.pitch = second && !secondary ? 0.9 : 1;
        u.onstart = () => {
          started = true;
          clearTimeout(startTimer);
        };
        u.onerror = () => {
          if (i === lines.length - 1 || !started) finish();
        };
        if (i === lines.length - 1) u.onend = finish;
        live.add(u);
        utterances.push(u);
        synth.speak(u);
      });
      if (synth.paused) synth.resume();

      const words = lines.join(' ').split(/\s+/).length;
      watchdog = setTimeout(finish, (words / (2.2 * r)) * 1000 + 3000 + lines.length * 600);
      startTimer = setTimeout(() => {
        if (started) return;
        if (gen === generation) {
          generation++;
          synth.cancel();
        }
        finish();
      }, 3000);
    };

    // Sin nada sonando se habla de inmediato, dentro del toque.
    if (busy) setTimeout(enqueue, 150);
    else enqueue();
  });
}

export function stop() {
  generation++;
  if (supported && (synth.speaking || synth.pending)) synth.cancel();
}
