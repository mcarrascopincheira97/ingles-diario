// Crea ejercicios a partir de las palabras y corrige las respuestas.
import { normalize, isAcceptable } from './normalize.js';
import { shuffle } from './rng.js';

const target = (word) => word.example.en.match(/\{(.+?)\}/)[1];
export const plain = (text) => text.replace(/[{}]/g, '');

const others = (word, pool, rng) => shuffle(rng, pool.filter((w) => w.id !== word.id)).slice(0, 3);

// mode: 'choose' (español → inglés), 'listen', 'cloze' o 'dictation'.
export function wordExercise(word, pool, mode, rng) {
  const base = { id: word.id, audioId: word.id, focus: 'Vocabulario de la unidad', explanation: `${word.en}: ${word.es}.` };
  const sentence = plain(word.example.en);
  if (mode === 'choose') {
    return { ...base, type: 'mcq', ask: '¿Cómo se dice en inglés?', prompt: word.es, promptLang: 'es', options: shuffle(rng, [word, ...others(word, pool, rng)]).map((w) => w.en), answer: word.en };
  }
  if (mode === 'listen') {
    return { ...base, type: 'listen', prompt: '¿Qué significa la frase?', promptLang: 'es', optionsLang: 'es', options: shuffle(rng, [word, ...others(word, pool, rng)]).map((w) => w.example.es), answer: word.example.es, transcript: sentence };
  }
  if (mode === 'cloze') {
    const form = target(word);
    return { ...base, type: 'cloze', prompt: word.example.en.replace(/\{.+?\}/, '___'), es: word.example.es, hint: `Empieza con «${form[0].toLowerCase()}»`, accept: [form], tolerant: true };
  }
  return { ...base, type: 'dictation', es: word.example.es, accept: [sentence], tolerant: true };
}

// Forma de repasar una palabra: va de reconocer a escribir.
export function modeFor(card) {
  if (!card.S || card.S < 1.5) return 'choose';
  return ['listen', 'cloze', 'dictation', 'cloze'][(card.reps - 1) % 4];
}

// Ejercicio escrito en el contenido, con sus opciones o fichas mezcladas.
export function authored(ex, rng) {
  const out = { ...ex };
  if (ex.options) out.options = shuffle(rng, ex.options);
  if (ex.type === 'order') out.tokens = shuffle(rng, tokensOf(ex.answer));
  if (ex.type === 'dictation') {
    out.audioId = ex.id;
    out.tolerant = true;
  }
  return out;
}

export function tokensOf(sentence) {
  const words = sentence.replace(/[.?!]$/, '').split(' ');
  if (!/^I('|$)/.test(words[0])) words[0] = words[0].toLowerCase();
  return words;
}

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

// { correct, typo }. La tolerancia a errores de tipeo solo se usa en palabras y
// dictados: en gramática una letra puede cambiar la respuesta (work / works).
export function check(ex, input) {
  if (input == null) return { correct: false, typo: false };
  if (ex.options) return { correct: input === ex.answer, typo: false };
  const accepted = ex.type === 'order' ? [ex.answer, ...(ex.accept ?? [])] : ex.accept;
  if (isAcceptable(input, accepted)) return { correct: true, typo: false };
  if (ex.tolerant) {
    const n = normalize(input);
    const near = accepted.map(normalize).some((a) => a.length >= 5 && distance(n, a) <= (ex.type === 'dictation' ? 2 : 1));
    if (near) return { correct: true, typo: true };
  }
  return { correct: false, typo: false };
}

export const solution = (ex) => ex.answer ?? ex.accept[0];
