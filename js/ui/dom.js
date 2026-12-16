// Ayudas mínimas para construir la interfaz sin framework.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Texto en inglés: VoiceOver lo lee con pronunciación inglesa.
export const en = (text, tag = 'span', props = {}) => h(tag, { lang: 'en', ...props }, text);

export const btn = (label, onClick, variant = 'primary', props = {}) =>
  h('button', { type: 'button', class: `btn btn-${variant}`, onClick, ...props }, label);

export function announce(text) {
  const el = document.getElementById('announcer');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => (el.textContent = text), 50);
}

export function formatDate(ts) {
  return new Date(ts).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
}
