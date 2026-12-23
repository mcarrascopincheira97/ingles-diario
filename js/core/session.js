// Arma la sesión del día y calcula qué cambia al terminarla. Lógica pura.
//
// Cada lección se divide en 2 partes: A (3 palabras, gramática, escucha y 2 preguntas)
// y B (2 palabras, frases para hablar y 3 preguntas). Una sesión corta avanza una
// parte y una normal avanza dos.
import { retrievability, review, inferGrade } from './srs.js';
import { wordExercise, modeFor, authored } from './exercise.js';
import { shuffle } from './rng.js';
import { withAlt, partsOf, currentUnit, lessonsByUnit } from './route.js';

export { currentUnit };

export const SESSION = {
  parts: { 5: 1, 8: 2, 15: 2 },
  reviews: { 5: 8, 8: 12, 15: 40 },
  newPerDay: 8,
  returnGap: 4, // días sin practicar para ofrecer una sesión corta de regreso
  returnReviews: 8,
  extraPractice: 8,
  maxQuiz: 5,
  passRatio: 0.8,
};

export function indexUnits(source) {
  const units = source.map((u) => ({ ...u, lessons: u.lessons.map(withAlt) }));
  const words = new Map();
  const exercises = new Map();
  for (const u of units) {
    for (const l of u.lessons.flatMap((x) => (x.alt ? [x, x.alt] : [x]))) {
      for (const w of l.words) words.set(w.id, { ...w, unit: u.id });
      for (const e of l.quiz) exercises.set(e.id, e);
    }
    for (const e of u.control) exercises.set(e.id, e);
  }
  return { units, words, exercises };
}

const stateOf = (states, unit) => states.get(unit.id) ?? { id: unit.id, part: 0, status: 'active', reinforce: null, attempts: 0 };

// Precisión de las últimas 3 sesiones, o null si hay pocas respuestas.
export function recentAccuracy(sessions) {
  const last = sessions.slice(-3);
  const total = last.reduce((s, x) => s + x.total, 0);
  return total >= 10 ? last.reduce((s, x) => s + x.correct, 0) / total : null;
}

export function sessionKind({ index, states, sessions, today }) {
  const last = sessions.at(-1);
  if (last && today - last.day >= SESSION.returnGap) return 'return';
  const unit = currentUnit(index.units, states);
  if (!unit) return 'review';
  const st = stateOf(states, unit);
  if (st.reinforce) return 'reinforce';
  return st.part >= partsOf(unit) ? 'control' : 'daily';
}

export function planSession({ index, states, cards, sessions, today, duration, work, seed }) {
  const rng = { rng: seed >>> 0 };
  const kind = sessionKind({ index, states, sessions, today });
  const unit = currentUnit(index.units, states);
  const st = unit && stateOf(states, unit);
  const route = unit && lessonsByUnit({ units: index.units, states, work }).get(unit.id);
  const known = new Set(cards.map((c) => c.id));
  const accuracy = recentAccuracy(sessions);
  const poolOf = (word) => [...index.words.values()].filter((w) => w.unit === word.unit);

  const reviewStep = (card) => {
    const word = index.words.get(card.id);
    const ex = word ? wordExercise(word, poolOf(word), modeFor(card), rng) : authored(index.exercises.get(card.id), rng);
    return { k: 'ex', src: 'review', cardId: card.id, ex };
  };
  // Los más cerca de olvidarse van primero.
  const reviews = (max, padding = 0) => {
    const usable = cards.filter((c) => index.words.has(c.id) || index.exercises.has(c.id));
    const due = usable.filter((c) => c.due <= today).sort((a, b) => retrievability(a, today) - retrievability(b, today)).slice(0, max);
    // Relleno con las más débiles, sin repetir lo que ya se vio hoy.
    const extra = usable.filter((c) => c.due > today && c.last < today).sort((a, b) => a.S - b.S).slice(0, Math.max(0, padding - due.length));
    return [...due, ...extra].map(reviewStep);
  };

  // Ya hiciste todo lo de hoy y quieres seguir: practicas lo más débil sin mover sus repasos.
  const extraPractice = () =>
    cards
      .filter((c) => index.words.has(c.id))
      .sort((a, b) => a.S - b.S)
      .slice(0, SESSION.extraPractice)
      .map((c) => ({ k: 'ex', src: 'extra', ex: reviewStep(c).ex }));

  const plan = { kind, unitId: unit?.id ?? null, day: today, duration, parts: 0, alts: [], steps: [] };

  if (kind === 'control') {
    const words = shuffle(rng, route.flatMap((l) => l.words)).slice(0, 4);
    const steps = [
      ...words.map((w) => ({ k: 'ex', src: 'control', wordId: w.id, ex: wordExercise(index.words.get(w.id), poolOf(index.words.get(w.id)), 'cloze', rng) })),
      ...unit.control.map((e) => ({ k: 'ex', src: 'control', ex: authored(e, rng) })),
    ];
    plan.steps = shuffle(rng, steps);
    return plan;
  }

  if (kind === 'reinforce') {
    const failed = st.reinforce;
    const focuses = new Set(failed.map((id) => index.exercises.get(id)?.focus).filter(Boolean));
    const lessons = route.filter((l) => l.quiz.some((q) => focuses.has(q.focus))).slice(0, 2);
    const related = shuffle(rng, route.flatMap((l) => l.quiz).filter((q) => focuses.has(q.focus))).slice(0, 6);
    const failedWords = failed.filter((id) => index.words.has(id)).map((id) => index.words.get(id));
    plan.steps = [
      ...lessons.map((l) => ({ k: 'tip', tip: l.tip })),
      ...failedWords.map((w) => ({ k: 'word', wordId: w.id })),
      ...failedWords.map((w) => ({ k: 'ex', src: 'quiz', ex: wordExercise(w, poolOf(w), 'choose', rng) })),
      ...related.map((q) => ({ k: 'ex', src: 'quiz', ex: authored(q, rng) })),
      ...failed.filter((id) => index.exercises.has(id)).map((id) => ({ k: 'ex', src: 'quiz', ex: authored(index.exercises.get(id), rng) })),
    ];
    return plan;
  }

  if (kind === 'return' || kind === 'review') {
    plan.steps = reviews(kind === 'return' ? SESSION.returnReviews : SESSION.reviews[duration], SESSION.returnReviews);
    if (!plan.steps.length && kind === 'review') plan.steps = extraPractice();
    if (plan.steps.length || kind === 'review') return plan;
  }

  // Sesión normal. Adaptación: sobre 90% avanza más; bajo 60% avanza menos y repasa más.
  let want = SESSION.parts[duration];
  if (accuracy != null && accuracy > 0.9) want++;
  if (accuracy != null && accuracy < 0.6) want--;
  let room = SESSION.newPerDay - cards.filter((c) => c.added === today && index.words.has(c.id)).length;
  const parts = [];
  for (let p = st.part; p < partsOf(unit) && parts.length < want; p++) {
    const lesson = route[Math.floor(p / 2)];
    const isA = p % 2 === 0;
    const words = isA ? lesson.words.slice(0, 3) : lesson.words.slice(3);
    const fresh = words.filter((w) => !known.has(w.id));
    if (fresh.length > room) break;
    room -= fresh.length;
    parts.push({ lesson, isA, words, fresh });
    if (lesson === unit.lessons[Math.floor(p / 2)].alt) plan.alts.push(lesson.id);
  }
  plan.parts = parts.length;
  plan.steps = reviews(SESSION.reviews[duration], accuracy != null && accuracy < 0.6 ? 10 : parts.length ? 0 : 8);

  const practice = [];
  const listening = [];
  const speak = [];
  let quiz = [];
  for (const { lesson, isA, words, fresh } of parts) {
    plan.steps.push(...fresh.map((w) => ({ k: 'word', wordId: w.id })));
    if (isA) plan.steps.push({ k: 'tip', tip: lesson.tip });
    practice.push(...fresh.map((w) => ({ k: 'ex', src: 'new', cardId: w.id, ex: wordExercise(index.words.get(w.id), poolOf(index.words.get(w.id)), 'choose', rng) })));
    if (isA) listening.push({ k: 'ex', src: 'listening', ex: authored({ ...lesson.listening, type: 'listen', audioId: lesson.listening.id, focus: 'Comprensión de escucha', transcript: [].concat(lesson.listening.audio) }, rng) });
    speak.push(...(isA ? lesson.speak.slice(0, 1) : lesson.speak.slice(1)).map((s) => ({ k: 'speak', ...s })));
    quiz.push(...(isA ? lesson.quiz.slice(0, 2) : lesson.quiz.slice(2)).map((q) => ({ k: 'ex', src: 'quiz', ex: authored(q, rng) })));
    if (parts.length === 1) {
      const w = index.words.get(words[0].id);
      if (isA) quiz.push({ k: 'ex', src: 'quiz', ex: wordExercise(w, poolOf(w), 'cloze', rng) });
      else listening.push({ k: 'ex', src: 'listening', ex: wordExercise(w, poolOf(w), 'listen', rng) });
    }
  }
  // Si avanzas rápido, se quitan primero las preguntas de alternativas.
  while (quiz.length > SESSION.maxQuiz) {
    const i = quiz.findIndex((s) => s.ex.type === 'mcq');
    quiz.splice(i < 0 ? 0 : i, 1);
  }
  plan.steps.push(...shuffle(rng, practice), ...listening, ...speak, ...quiz);
  if (!plan.steps.length) plan.steps = extraPractice();
  return plan;
}

// Tarjeta que cambia con una respuesta, o null. Las palabras y repasos siempre
// cuentan; una pregunta de lección fallada se convierte en tarjeta para repasarla.
export function cardAfter({ step, answer, cards, index, today }) {
  let id = step.cardId;
  if (!id && step.src === 'quiz' && !answer.correct && index.exercises.has(step.ex.id)) id = step.ex.id;
  if (!id) return null;
  const grade = inferGrade({ ...answer, type: step.ex.type });
  return { grade, card: review(cards.get(id) ?? { id }, grade, today) };
}

// Resumen y cambios al terminar. results: [{ id, src, wordId, focus, correct, ms }]
export function finishSession({ plan, results, state, unit }) {
  const scored = results.filter((r) => r.src !== 'retry');
  const correct = scored.filter((r) => r.correct).length;
  const summary = { kind: plan.kind, day: plan.day, total: scored.length, correct, newWords: scored.filter((r) => r.src === 'new').length };
  const misses = new Map();
  for (const r of scored) if (!r.correct && r.focus) misses.set(r.focus, (misses.get(r.focus) ?? 0) + 1);
  summary.weak = [...misses].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([f]) => f);

  let next = null;
  if (unit) {
    next = { id: unit.id, part: 0, status: 'active', reinforce: null, attempts: 0, ...state };
    if (plan.kind === 'daily' || plan.kind === 'return') {
      next.part += plan.parts;
      if (plan.alts?.length) next.alts = [...new Set([...(next.alts ?? []), ...plan.alts])];
    }
    if (plan.kind === 'reinforce') next.reinforce = null;
    if (plan.kind === 'control') {
      const ratio = scored.length ? correct / scored.length : 0;
      summary.passed = ratio >= SESSION.passRatio;
      next.attempts++;
      next.score = Math.round(ratio * 100);
      if (summary.passed) next.status = 'passed';
      else next.reinforce = scored.filter((r) => !r.correct).map((r) => r.id);
    }
  }
  return { summary, state: next };
}
