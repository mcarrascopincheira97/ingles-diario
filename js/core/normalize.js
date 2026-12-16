// Normalización de respuestas escritas: mayúsculas, puntuación, espacios,
// apóstrofos del teclado del iPhone y contracciones (I'm = I am).

const SPECIAL = [
  [/\bwon't\b/g, 'will not'],
  [/\bshan't\b/g, 'shall not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bcan not\b/g, 'cannot'],
  [/\bain't\b/g, 'is not'],
  [/\blet's\b/g, 'let us'],
];

// 's solo se expande en pronombres/palabras donde significa "is".
// En sustantivos (the manager's report) es posesivo y se deja igual.
const S_IS = ['it', 'that', 'what', 'there', 'he', 'she', 'where', 'who', 'how', 'here', 'this', 'when', 'why'];

const GENERIC = [
  [/n't\b/g, ' not'],
  [/'m\b/g, ' am'],
  [/'re\b/g, ' are'],
  [/'ve\b/g, ' have'],
  [/'ll\b/g, ' will'],
  [/'d\b/g, ' would'],
];

export function normalize(text) {
  let s = String(text ?? '')
    .normalize('NFC')
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase();
  for (const [re, rep] of SPECIAL) s = s.replace(re, rep);
  s = s.replace(new RegExp(`\\b(${S_IS.join('|')})'s\\b`, 'g'), '$1 is');
  for (const [re, rep] of GENERIC) s = s.replace(re, rep);
  return s
    .replace(/[-–—/]/g, ' ')
    .replace(/[.,!?;:"()\[\]¡¿…']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ¿La respuesta escrita coincide con alguna variante aceptada?
export function isAcceptable(input, accepted) {
  const n = normalize(input);
  if (!n) return false;
  return accepted.some((a) => normalize(a) === n);
}
