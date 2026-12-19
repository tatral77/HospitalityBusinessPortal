import { parseForecastCsv } from './forecast-parser';

const HEAD = 'Week (Start Date),2026 Base ($),2027 Conservative ($),2027 Base ($),2027 Optimistic ($),2027 Selected ($),Selected vs 2026 %,Quarter';
const row = (week: string, n = '"$30,000.00"') => `${week},${n},"$28,000.00","$29,000.50","$30,500.00","$29,000.50",-$0.03,Q1`;

describe('parseForecastCsv', () => {
  it('reads weeks, dollar amounts, a BOM and Windows line endings', () => {
    const p = parseForecastCsv('\uFEFF' + [HEAD, row('P1W1  (12/31/26)'), row('P1W2  (01/07/27)'), ''].join('\r\n'));
    expect(p).toMatchObject({ forecastYear: 2027, priorYear: 2026, skipped: 0 });
    expect(p.lines).toHaveLength(2);
    expect(p.lines[0]).toMatchObject({
      line: 2, weekText: 'P1W1 (12/31/26)', startDate: '2026-12-31', error: null,
      priorBase: 30000, conservative: 28000, base: 29000.5, optimistic: 30500, selected: 29000.5,
    });
  });

  it('finds columns by heading, whatever their order', () => {
    const p = parseForecastCsv('Week,2028 Selected,2028 Base,2028 Optimistic,2028 Conservative\n01/06/2028,4,3,5,2\n');
    expect(p).toMatchObject({ forecastYear: 2028, priorYear: null });
    expect(p.lines[0]).toMatchObject({ startDate: '2028-01-06', selected: 4, base: 3, optimistic: 5, conservative: 2, priorBase: null, error: null });
  });

  it('flags duplicates, bad dates and bad amounts, and skips total rows', () => {
    const p = parseForecastCsv(
      [HEAD, row('P1W1 (12/31/26)'), row('P1W1 (12/31/26)'), row('P1W3 (02/30/27)'), row('P1W4'), row('P2W1 (01/28/27)', '(500.00)'), row('P2W2 (02/04/27)', '"$1,00"'), row('Total')].join('\n'),
    );
    expect(p.skipped).toBe(1);
    expect(p.lines.map((l) => l.error)).toEqual([
      null,
      'Same week as line 2.',
      'No valid start date (expected mm/dd/yy).',
      'No valid start date (expected mm/dd/yy).',
      'Missing or invalid amount: 2026 base.',
      'Missing or invalid amount: 2026 base.',
    ]);
  });

  it('refuses other files with a clear message', () => {
    expect(() => parseForecastCsv('')).toThrow('empty');
    expect(() => parseForecastCsv('Item,Qty\nEggs,3')).toThrow(/Missing column: Week/);
    expect(() => parseForecastCsv('Week,2027 Selected,2027 Base\n12/31/26,1,1')).toThrow(/"YYYY Conservative", "YYYY Optimistic"/);
    expect(() => parseForecastCsv(HEAD)).toThrow('no week rows');
  });
});
