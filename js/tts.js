// Voz en inglés con speechSynthesis (sin internet ni servidor).
// En iOS: las voces cargan con retraso, el primer audio debe partir con un toque
// y el evento "onend" a veces no llega; por eso hay un temporizador de respaldo.

const RATES = { normal: 1.0, slow: 0.7 };
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|junior|ralph|kathy/i;
const ROBOTIC = /eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|fred/i;
const GOOD = /samantha|ava|allison|susan|tom|evan|nathan|zoe|joelle|noelle|aaron|nicky|siri/i;

export const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

let voicesPromise = null;
let generation = 0;
const live = new Set(); // evita que iOS libere el utterance antes de terminar

function loadVoices() {
  if (!supported) return Promise.resolve([]);
  if (voicesPromise) return voicesPromise;
  voicesPromise = new Promise((resolve) => {
    const synth = window.speechSynthesis;
    let tries = 0;
    const check = () => {
      const v = synth.getVoices();
      if (v.length || ++tries > 30) {
        clearInterval(timer);
        synth.removeEventListener?.('voiceschanged', check);
        if (!v.length) voicesPromise = null; // reintentar más tarde
        resolve(v);
      }
    };
    const timer = setInterval(check, 100);
    synth.addEventListener?.('voiceschanged', check);
    check();
  });
  return voicesPromise;
}

function score(v) {
  const id = `${v.name} ${v.voiceURI}`;
  if (!/^en[-_]US/i.test(v.lang) || NOVELTY.test(id)) return -1;
  let s = 10;
  if (/premium/i.test(id)) s += 30;
  else if (/enhanced/i.test(id)) s += 20;
  if (GOOD.test(id)) s += 10;
  if (ROBOTIC.test(id)) s -= 9;
  if (v.localService) s += 2;
  return s;
}

export async function pickVoices() {
  const voices = await loadVoices();
  let ranked = voices.map((v) => [score(v), v]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0]).map(([, v]) => v);
  if (!ranked.length) ranked = voices.filter((v) => /^en/i.test(v.lang) && !NOVELTY.test(v.name));
  return { primary: ranked[0] || null, secondary: ranked.find((v) => v !== ranked[0] && score(v) >= 10) || null };
}

function speakLine(text, { voice, rate, pitch, gen }) {
  return new Promise((resolve) => {
    if (gen !== generation) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    if (voice) u.voice = voice;
    u.rate = rate;
    u.pitch = pitch;
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      live.delete(u);
      resolve();
    };
    u.onend = end;
    u.onerror = end;
    live.add(u);
    const words = text.split(/\s+/).length;
    const timer = setTimeout(end, (words / (2.4 * rate)) * 1000 + 4000);
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(u);
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Lee un texto o un diálogo (arreglo de líneas, alternando dos voces si existen).
export async function speak(input, { rate = 'normal' } = {}) {
  if (!supported) return;
  stop();
  const gen = generation;
  const { primary, secondary } = await pickVoices();
  const lines = Array.isArray(input) ? input : [input];
  for (let i = 0; i < lines.length; i++) {
    if (gen !== generation) return;
    const second = i % 2 === 1;
    await speakLine(lines[i], {
      voice: second && secondary ? secondary : primary,
      pitch: second && !secondary ? 0.85 : 1,
      rate: RATES[rate] ?? 1,
      gen,
    });
    if (i < lines.length - 1) await wait(350);
  }
}

export function stop() {
  generation++;
  if (supported) window.speechSynthesis.cancel();
}

export async function voiceName() {
  const { primary } = await pickVoices();
  return primary ? primary.name : null;
}
