const DAY_MS = 24 * 60 * 60 * 1000;

/** Thursday 7:00 AM opening the Denny's week that contains January 1 (same rule as the backend calendar). */
function dennysYearStart(year: number): number {
  const jan1 = new Date(`${year}-01-01T07:00:00.000-06:00`);
  return jan1.getTime() - ((jan1.getUTCDay() - 4 + 7) % 7) * DAY_MS;
}

/** The Denny's year a moment falls in: late December can already belong to next year (12-31-2026 is 2027 W01). */
export function dennysYearOf(now: Date = new Date()): number {
  const y = now.getUTCFullYear();
  if (now.getTime() >= dennysYearStart(y + 1)) return y + 1;
  return now.getTime() >= dennysYearStart(y) ? y : y - 1;
}
