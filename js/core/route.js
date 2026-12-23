// Ruta de unidades: qué versión de cada lección toca según el % de trabajo, y
// cuánto llevas del nivel. Lógica pura.
//
// Una lección puede tener `alt`: la misma gramática con otro tema (general ↔ trabajo).

export const WORK_CHOICES = [15, 30, 50, 70]; // % de lecciones de trabajo
export const DEFAULT_WORK = 30;

// La alternativa puede reutilizar palabras (por id) y la explicación de la original.
export function withAlt(lesson) {
  if (!lesson.alt) return lesson;
  const words = lesson.alt.words.map((w) => (typeof w === 'string' ? lesson.words.find((x) => x.id === w) : w));
  return { ...lesson, alt: { ...lesson.alt, tip: lesson.alt.tip ?? lesson.tip, words } };
}

export const partsOf = (unit) => unit.lessons.length * 2;
export const currentUnit = (units, states) => units.find((u) => states.get(u.id)?.status !== 'passed') ?? null;

// unidad → sus lecciones, ya con la versión que corresponde. Lo que empezaste no
// cambia aunque muevas el ajuste; lo que viene compensa para acercarse al % elegido.
export function lessonsByUnit({ units, states, work = DEFAULT_WORK }) {
  const out = new Map();
  let n = 0;
  let workCount = 0;
  const all = units.flatMap((u) => u.lessons);
  const quota = Math.round((all.length * work) / 100);
  for (const u of units) {
    const st = states.get(u.id);
    out.set(u.id, u.lessons.map((l, i) => {
      let pick = l;
      if (l.alt) {
        const started = st?.status === 'passed' || (st?.part ?? 0) > i * 2;
        // Reparte el trabajo de forma pareja y reserva cupo para lecciones que solo existen de trabajo.
        const reserved = all.slice(n + 1).filter((x) => !x.alt && x.topic === 'work').length;
        const wantWork = workCount + 1 <= (work / 100) * (n + 1) + 0.5 && workCount + 1 + reserved <= quota;
        const useAlt = started ? Boolean(st.alts?.includes(l.alt.id)) : (l.alt.topic === 'work') === wantWork;
        if (useAlt) pick = l.alt;
      }
      n++;
      if (pick.topic === 'work') workCount++;
      return pick;
    }));
  }
  return out;
}

// Avance en las unidades de un nivel: cada parte de lección y el control valen un paso.
export function levelProgress({ units, states, level }) {
  const list = units.filter((u) => u.level === level);
  let steps = 0;
  let done = 0;
  let passed = 0;
  for (const u of list) {
    const st = states.get(u.id);
    steps += partsOf(u) + 1;
    if (st?.status === 'passed') {
      passed++;
      done += partsOf(u) + 1;
    } else done += Math.min(st?.part ?? 0, partsOf(u));
  }
  return { units: list.length, passed, percent: steps ? Math.floor((done / steps) * 100) : 0 };
}
