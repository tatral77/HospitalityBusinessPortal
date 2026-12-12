import * as XLSX from 'xlsx';

export type ColumnType = 'text' | 'money' | 'pct' | 'number' | 'date';

export interface ReportColumn {
  key: string;
  label: string;
  type?: ColumnType;
}

export interface ReportResult {
  key: string;
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  rows: Record<string, any>[];
  totals?: Record<string, any>;
}

function cellValue(v: any, type?: ColumnType) {
  if (v === null || v === undefined) return '';
  if (type === 'date') {
    const d = v instanceof Date ? v : new Date(v);
    return isNaN(d.getTime()) ? String(v) : d.toISOString().slice(0, 10);
  }
  if (type === 'money' || type === 'pct' || type === 'number') {
    const n = Number(v);
    return isFinite(n) ? n : '';
  }
  return String(v);
}

/** Neutralize spreadsheet formula injection for text cells (=, +, -, @ at start). */
function safeText(s: string) {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function toCsv(report: ReportResult): string {
  const esc = (v: any) => {
    const s = typeof v === 'number' ? String(v) : safeText(String(v));
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [report.columns.map((c) => esc(c.label)).join(',')];
  for (const r of report.rows) {
    lines.push(report.columns.map((c) => esc(cellValue(r[c.key], c.type))).join(','));
  }
  if (report.totals) {
    lines.push(report.columns.map((c, i) => esc(i === 0 ? 'TOTAL' : cellValue(report.totals![c.key], c.type))).join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

export function toXlsx(report: ReportResult): Buffer {
  const aoa: any[][] = [];
  aoa.push([report.title]);
  if (report.subtitle) aoa.push([report.subtitle]);
  aoa.push([]);
  const headerRow = aoa.length;
  aoa.push(report.columns.map((c) => c.label));
  for (const r of report.rows) {
    aoa.push(
      report.columns.map((c) => {
        const v = cellValue(r[c.key], c.type);
        return typeof v === 'string' ? safeText(v) : v;
      }),
    );
  }
  if (report.totals) {
    aoa.push(report.columns.map((c, i) => (i === 0 ? 'TOTAL' : cellValue(report.totals![c.key], c.type))));
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // Number formats for money / percent columns.
  report.columns.forEach((c, ci) => {
    const fmt = c.type === 'money' ? '"$"#,##0.00' : c.type === 'pct' ? '0.00"%"' : c.type === 'number' ? '#,##0.##' : null;
    if (!fmt) return;
    for (let ri = headerRow + 1; ri < aoa.length; ri++) {
      const ref = XLSX.utils.encode_cell({ r: ri, c: ci });
      if (ws[ref] && typeof ws[ref].v === 'number') ws[ref].z = fmt;
    }
  });
  ws['!cols'] = report.columns.map((c) => ({
    wch: Math.min(40, Math.max(c.label.length + 2, c.type === 'text' || !c.type ? 18 : 12)),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, report.key.slice(0, 31));
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
