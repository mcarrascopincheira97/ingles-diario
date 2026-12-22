import { DAY_MS } from './constants.js';

// Número de día según la hora local del teléfono (cambia a medianoche).
export function dayNumber(ts = Date.now()) {
  return Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000) / DAY_MS);
}
