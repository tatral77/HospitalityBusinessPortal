export interface ForecastLine {
  line: number; // line in the file, counting the header as 1
  weekText: string;
  startDate: string | null; // yyyy-mm-dd
  priorBase: number | null;
  conservative: number | null;
  base: number | null;
  optimistic: number | null;
  selected: number | null;
  error: string | null;
}

export interface ParsedForecast {
  forecastYear: number;
  priorYear: number | null;
  lines: ForecastLine[];
  skipped: number; // total / note rows that carry no week
}

export const SCENARIOS = ['conservative', 'base', 'optimistic', 'selected'] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** Split CSV text into records, honoring quoted fields (amounts contain commas). */
function parseCsv(text: string): { line: number; cells: string[] }[] {
  const out: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let startLine = 1;
  const endRecord = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim())) out.push({ line: startLine, cells: cells.map((c) => c.trim()) });
    cells = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') cell += text[++i];
      else if (ch === '"') quoted = false;
      else cell += ch;
      if (ch === '\n') line++;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      cells.push(cell);
      cell = '';
    } else if (ch === '\n') {
      endRecord();
      startLine = ++line;
    } else if (ch !== '\r') cell += ch;
  }
  endRecord();
  return out;
}

/** "$40,579.00" -> 40579. Null for anything that is not a plain positive amount. */
function amount(cell: string | undefined): number | null {
  const s = (cell || '').replace(/[$\s]/g, '');
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s.replace(/,/g, '')) * 100) / 100;
  return n > 0 && n <= 10_000_000 ? n : null;
}

/** "P1W1  (12/31/26)" or "12/31/2026" -> "2026-12-31". */
function weekStart(text: string): string | null {
  const m = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/);
  if (!m) return null;
  const iso = `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null; // rejects 02/30
}

/**
 * Reads a sales forecast CSV: one row per week with the prior year's base and the
 * forecast year's Conservative / Base / Optimistic / Selected amounts. Columns are
 * found by their headings ("2027 Base ($)"), so their order does not matter. The
 * "Selected vs 2026 %" column is ignored: spreadsheets export it as dollars.
 * Throws an Error with a user-facing message if the headings are not recognised.
 */
export function parseForecastCsv(text: string): ParsedForecast {
  const records = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!records.length) throw new Error('The file is empty.');
  const heads = records[0].cells;
  const weekCol = heads.findIndex((h) => /^week\b/i.test(h));
  const cols = heads
    .map((h, col) => {
      const m = h.match(/^(20\d\d)\s+(conservative|base|optimistic|selected)\b/i);
      return m && { col, year: Number(m[1]), scenario: m[2].toLowerCase() as Scenario };
    })
    .filter((c): c is { col: number; year: number; scenario: Scenario } => !!c);
  const forecastYear = cols.find((c) => c.scenario === 'selected')?.year;
  const colFor = (scenario: Scenario) => cols.find((c) => c.year === forecastYear && c.scenario === scenario)?.col;
  const missing = SCENARIOS.filter((s) => colFor(s) === undefined);
  if (weekCol < 0 || !forecastYear || missing.length) {
    const want = weekCol < 0 ? 'Week (Start Date)' : missing.map((s) => `"YYYY ${s[0].toUpperCase()}${s.slice(1)}"`).join(', ');
    throw new Error(`This doesn't look like a sales forecast file. Missing column: ${want}.`);
  }
  const prior = cols.find((c) => c.scenario === 'base' && c.year === forecastYear - 1);

  const lines: ForecastLine[] = [];
  const seen = new Map<string, number>();
  let skipped = 0;
  for (const { line, cells } of records.slice(1)) {
    const weekText = (cells[weekCol] || '').replace(/\s+/g, ' ');
    // Totals and notes have no week code and no date.
    if (!/\d{1,2}\/\d{1,2}|\bP\d+W\d+\b/i.test(weekText)) {
      skipped++;
      continue;
    }
    const startDate = weekStart(weekText);
    const row: ForecastLine = {
      line,
      weekText,
      startDate,
      priorBase: prior ? amount(cells[prior.col]) : null,
      conservative: amount(cells[colFor('conservative')!]),
      base: amount(cells[colFor('base')!]),
      optimistic: amount(cells[colFor('optimistic')!]),
      selected: amount(cells[colFor('selected')!]),
      error: null,
    };
    const bad: string[] = SCENARIOS.filter((s) => row[s] === null);
    if (prior && cells[prior.col] && row.priorBase === null) bad.push(`${prior.year} base`);
    if (!startDate) row.error = 'No valid start date (expected mm/dd/yy).';
    else if (seen.has(startDate)) row.error = `Same week as line ${seen.get(startDate)}.`;
    else if (bad.length) row.error = `Missing or invalid amount: ${bad.join(', ')}.`;
    if (startDate && !seen.has(startDate)) seen.set(startDate, line);
    lines.push(row);
  }
  if (!lines.length) throw new Error('The file has headings but no week rows.');
  return { forecastYear, priorYear: prior?.year ?? null, lines, skipped };
}
