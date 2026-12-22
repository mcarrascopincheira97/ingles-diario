// Repetición espaciada con FSRS 4.5 (parámetros por defecto publicados).
// S (estabilidad) = días hasta que la probabilidad de recordar baja a 90%.
// D (dificultad) = de 1 a 10. Trabajamos con días enteros (número de día local).
// Se eligió FSRS en vez de SM-2 porque tolera mejor los repasos atrasados.

const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DECAY = -0.5;
const FACTOR = 19 / 81;
const MAX_INTERVAL = 365;
export const MASTERED_DAYS = 21;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const initialD = (g) => clamp(W[4] - (g - 3) * W[5], 1, 10);

export function retrievability(card, today) {
  return (1 + (FACTOR * Math.max(0, today - card.last)) / card.S) ** DECAY;
}

// Segundos razonables para responder cada tipo de ejercicio.
const EXPECTED = { mcq: 10, listen: 15, cloze: 18, order: 25, translate: 35, dictation: 40 };

// Nota inferida: 1 = no la supo, 2 = le costó, 3 = bien, 4 = muy fácil.
export function inferGrade({ correct, typo, ms, type }) {
  if (!correct) return 1;
  const t = ms / 1000 / (EXPECTED[type] ?? 20);
  if (typo || t > 2) return 2;
  return t < 0.4 ? 4 : 3;
}

// Devuelve la tarjeta actualizada. Sin tarjeta previa crea una nueva; en ese caso
// la nota máxima es "bien", porque acaba de ver la respuesta.
export function review(card, grade, today) {
  if (!card.S) {
    const g = Math.min(grade, 3);
    return schedule({ ...card, S: W[g - 1], D: initialD(g), reps: 1, lapses: g === 1 ? 1 : 0, added: today }, today);
  }
  const R = retrievability(card, today);
  const D = clamp(W[7] * initialD(3) + (1 - W[7]) * (card.D - W[6] * (grade - 3)), 1, 10);
  let S;
  if (grade === 1) {
    S = Math.min(card.S, W[11] * card.D ** -W[12] * ((card.S + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - R)));
  } else {
    const k = grade === 2 ? W[15] : grade === 4 ? W[16] : 1;
    S = card.S * (1 + Math.exp(W[8]) * (11 - card.D) * card.S ** -W[9] * (Math.exp(W[10] * (1 - R)) - 1) * k);
  }
  return schedule({ ...card, S: Math.max(0.1, S), D, reps: card.reps + 1, lapses: card.lapses + (grade === 1 ? 1 : 0) }, today);
}

function schedule(card, today) {
  const interval = clamp(Math.round(card.S), 1, MAX_INTERVAL);
  return { ...card, last: today, interval, due: today + interval };
}
