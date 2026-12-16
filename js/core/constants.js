// Constantes compartidas por la lógica y la interfaz.

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];

export const SKILLS = ['vocabulary', 'grammar', 'reading', 'listening'];

export const SKILL_NAMES_ES = {
  vocabulary: 'Vocabulario',
  grammar: 'Gramática',
  reading: 'Lectura',
  listening: 'Escucha',
  speaking: 'Hablar',
  writing: 'Escribir',
};

// Nombre visible de un índice de nivel (-1 = por debajo de A1).
export function levelName(idx) {
  return idx < 0 ? 'Pre-A1' : LEVELS[idx];
}

export const DAY_MS = 24 * 60 * 60 * 1000;
export const RETEST_DAYS = 28;
