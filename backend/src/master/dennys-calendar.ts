const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface CalendarWeek {
  year: number;
  weekNo: number;
  startsAt: Date;
  endsAt: Date;
  periodNo: number;
  month: number;
  label: string;
}

/** Thursday 7:00 AM that opens the Denny's week containing January 1 of the year. */
export function dennysYearStart(year: number): Date {
  const jan1 = new Date(`${year}-01-01T07:00:00.000-06:00`);
  const daysSinceThursday = (jan1.getUTCDay() - 4 + 7) % 7;
  return new Date(jan1.getTime() - daysSinceThursday * DAY_MS);
}

/**
 * 2027 on: 12 periods, 4-4-5 weeks per quarter (a 53rd week joins P12).
 * 2026 keeps the 4-week periods its recaps were already reported under.
 */
function periodFor(year: number, weekNo: number): number {
  if (year <= 2026) return Math.min(13, Math.ceil(weekNo / 4));
  const quarter = Math.min(3, Math.floor((weekNo - 1) / 13));
  const weekOfQuarter = weekNo - quarter * 13;
  return quarter * 3 + Math.min(3, Math.ceil(weekOfQuarter / 4));
}

const mmddyyyy = (d: Date) =>
  `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}-${d.getUTCFullYear()}`;

/**
 * Every week of a Denny's year. A year runs until the next one starts, so it has
 * 52 or 53 weeks and consecutive years never leave a gap or overlap.
 */
export function dennysCalendar(year: number): CalendarWeek[] {
  const start = dennysYearStart(year).getTime();
  const count = Math.round((dennysYearStart(year + 1).getTime() - start) / WEEK_MS);
  return Array.from({ length: count }, (_, i) => {
    const weekNo = i + 1;
    const startsAt = new Date(start + i * WEEK_MS);
    const endsAt = new Date(startsAt.getTime() + WEEK_MS);
    return {
      year,
      weekNo,
      startsAt,
      endsAt,
      periodNo: periodFor(year, weekNo),
      month: new Date(startsAt.getTime() + WEEK_MS / 2).getUTCMonth() + 1,
      label: `W${String(weekNo).padStart(2, '0')} (${mmddyyyy(startsAt)} 07:00 to ${mmddyyyy(endsAt)} 07:00)`,
    };
  });
}

/** The calendar week that starts at exactly this moment, or undefined if none does. */
export function calendarWeekStarting(startsAt: Date): CalendarWeek | undefined {
  const y = startsAt.getUTCFullYear();
  return [y, y + 1]
    .flatMap((year) => dennysCalendar(year))
    .find((w) => w.startsAt.getTime() === startsAt.getTime());
}
