// Racha flexible: un día sin practicar no la rompe si retomas al siguiente.
// Dos días seguidos sin practicar sí. Cuenta solo los días en que practicaste.
export function streak(practiceDays, today) {
  const days = [...new Set(practiceDays)].filter((d) => d <= today).sort((a, b) => b - a);
  const doneToday = days[0] === today;
  if (!days.length || today - days[0] > 2) return { count: 0, doneToday: false, lastChance: false };
  let count = 1;
  while (count < days.length && days[count - 1] - days[count] <= 2) count++;
  return { count, doneToday, lastChance: today - days[0] === 2 };
}
