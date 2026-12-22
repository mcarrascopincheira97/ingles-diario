// Convierte texto en español a los símbolos fonéticos que entiende Kokoro,
// con pronunciación latinoamericana (c, z y s suenan igual).
const UNSTRESSED = new Set('a al ante con de del desde el en la las lo los les le me mi mis nos o para pero por que se si sin su sus te tu tus un una y i e u como cuando donde aunque porque'.split(' '));
const STRONG = 'aeoáéóíú';
const PLAIN = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' };
const isVowel = (c) => c !== undefined && 'aeiouáéíóúü'.includes(c);

// after: último sonido de la palabra anterior ('' si hubo pausa).
function word(w, after) {
  if (/y$/.test(w)) w = w.slice(0, -1) + 'i'; // hoy, muy, y
  const out = []; // { p: sonido, nucleus, accent }
  const prev = () => out.at(-1)?.p.at(-1) ?? after;
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const n = w[i + 1];
    const front = n !== undefined && 'eiéí'.includes(n);
    const add = (p, skip = 0) => {
      out.push({ p });
      i += skip;
    };
    if (isVowel(c)) {
      const weak = 'iuü'.includes(c);
      const nextV = isVowel(n);
      const prevNucleus = i > 0 && out.at(-1)?.nucleus;
      const glide = weak && ((nextV && !(n === c)) || (prevNucleus && STRONG.includes(w[i - 1])));
      if (glide) add(c === 'i' ? 'j' : 'w');
      else out.push({ p: PLAIN[c] ?? c, nucleus: true, accent: 'áéíóú'.includes(c) });
    } else if (c === 'c' && n === 'h') add('ʧ', 1);
    else if (c === 'l' && n === 'l') add('ʝ', 1);
    else if (c === 'r' && n === 'r') add('r', 1);
    else if (c === 'q') add('k', 1);
    else if (c === 'g' && n === 'u' && 'eiéí'.includes(w[i + 2] ?? '-')) add(soft('ɡ', prev()), 1);
    else if (c === 'g' && front) add('x');
    else if (c === 'c' && front) add('s');
    else if (c === 'r') add(i === 0 || 'nls'.includes(w[i - 1]) ? 'r' : 'ɾ');
    else if (c === 'n') add('ckgqj'.includes(n ?? '-') ? 'ŋ' : 'bvp'.includes(n ?? '-') ? 'm' : 'n');
    else if (c === 'b' || c === 'v') add(soft('b', prev()));
    else if (c === 'd' || c === 'g') add(soft(c === 'g' ? 'ɡ' : c, prev()));
    else if (c === 'h') continue;
    else add({ c: 'k', j: 'x', z: 's', ñ: 'ɲ', y: 'ʝ', x: 'ks' }[c] ?? c);
  }
  const nuclei = out.filter((x) => x.nucleus);
  const accented = nuclei.find((x) => x.accent);
  const stressed = accented ?? (/[aeiouns]$/.test(w) && !/[aeo]i$/.test(w) && nuclei.length > 1 ? nuclei.at(-2) : nuclei.at(-1));
  return out.map((x) => (x === stressed && !UNSTRESSED.has(w) ? 'ˈ' : '') + x.p).join('');
}

// b, d y g se suavizan salvo al empezar, tras n/m y (la d) tras l.
function soft(p, before) {
  if (!before || 'nmŋ'.includes(before) || (p === 'd' && before === 'l')) return p;
  return { b: 'β', d: 'ð', ɡ: 'ɣ' }[p];
}

export function spanishPhonemes(text) {
  if (/\d/.test(text)) throw new Error(`Escribe los números con palabras: ${text}`);
  let last = '';
  return text
    .toLowerCase()
    .match(/[a-záéíóúüñ]+|[.,;:!?]/g)
    .map((t) => {
      if (/^[.,;:!?]$/.test(t)) {
        last = '';
        return `${t} `;
      }
      const p = word(t, last);
      last = p.at(-1);
      return p + ' ';
    })
    .join('')
    .replace(/ +([.,;:!?])/g, '$1')
    .trim();
}
