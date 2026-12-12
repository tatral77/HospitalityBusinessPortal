import * as XLSX from 'xlsx';
import { ReportResult, toCsv, toXlsx } from './export.util';

const report: ReportResult = {
  key: 'test-report',
  title: 'Test',
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'amount', label: 'Amount', type: 'money' },
    { key: 'when', label: 'Date', type: 'date' },
  ],
  rows: [
    { name: 'Comma, Inc', amount: 12.5, when: '2026-11-05T10:00:00.000Z' },
    { name: '=HYPERLINK("x")', amount: 3, when: null },
  ],
  totals: { amount: 15.5 },
};

describe('report export', () => {
  it('writes CSV with quoting, totals and formula protection', () => {
    const csv = toCsv(report).replace(/^﻿/, '');
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('Name,Amount,Date');
    expect(lines[1]).toBe('"Comma, Inc",12.5,2026-11-05');
    expect(lines[2].startsWith(`"'=HYPERLINK`)).toBe(true);
    expect(lines[3]).toBe('TOTAL,15.5,');
  });

  it('writes a readable XLSX workbook', () => {
    const buf = toXlsx(report);
    const wb = XLSX.read(buf, { type: 'buffer' });
    const rows: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
    expect(rows[0][0]).toBe('Test');
    const header = rows.findIndex((r) => r[0] === 'Name');
    expect(rows[header + 1]).toEqual(['Comma, Inc', 12.5, '2026-11-05']);
    expect(rows[rows.length - 1][1]).toBe(15.5);
  });
});
