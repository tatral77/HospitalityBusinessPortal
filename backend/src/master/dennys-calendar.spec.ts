import { calendarWeekStarting, dennysCalendar } from './dennys-calendar';

const day = (d: Date) => d.toISOString().slice(0, 10);

describe('dennysCalendar', () => {
  it('keeps 2026 as it was: 52 weeks from 01-01-2026', () => {
    const w = dennysCalendar(2026);
    expect(w).toHaveLength(52);
    expect(day(w[0].startsAt)).toBe('2026-01-01');
    expect(day(w[51].endsAt)).toBe('2026-12-31');
    expect(w[51].periodNo).toBe(13);
  });

  it('starts 2027 on 12-31-2026 with 4-4-5 periods', () => {
    const w = dennysCalendar(2027);
    expect(w).toHaveLength(52);
    expect(w[0].label).toBe('W01 (12-31-2026 07:00 to 01-07-2027 07:00)');
    expect(w[0].month).toBe(1);
    const perPeriod = Array.from({ length: 12 }, (_, i) => w.filter((x) => x.periodNo === i + 1).length);
    expect(perPeriod).toEqual([4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5]);
  });

  it('never leaves a gap or overlap between years', () => {
    const all = Array.from({ length: 30 }, (_, i) => dennysCalendar(2025 + i)).flat();
    all.slice(1).forEach((w, i) => expect(w.startsAt.getTime()).toBe(all[i].endsAt.getTime()));
    expect(all.every((w) => w.startsAt.getUTCDay() === 4)).toBe(true);
    expect(dennysCalendar(2031)).toHaveLength(53);
    expect(dennysCalendar(2031)[52].periodNo).toBe(12);
  });

  it('finds a week by its start, across the year boundary', () => {
    expect(calendarWeekStarting(new Date('2026-12-31T13:00:00Z'))).toMatchObject({ year: 2027, weekNo: 1 });
    expect(calendarWeekStarting(new Date('2027-12-30T13:00:00Z'))).toMatchObject({ year: 2028, weekNo: 1 });
    expect(calendarWeekStarting(new Date('2027-01-01T13:00:00Z'))).toBeUndefined();
  });
});
