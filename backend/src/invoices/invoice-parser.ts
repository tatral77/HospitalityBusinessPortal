/**
 * Turns the text of a vendor invoice (from a PDF) or a CSV export into a
 * structured invoice. The text parser handles the common McLane and produce
 * layouts — one item per line with item number, description, quantities, unit
 * price and extended price — and falls back to header fields only, flagging
 * anything it could not read so a person reviews it before posting.
 */

export interface ParsedInvoiceLine {
  vendorItemNo: string | null;
  description: string;
  qtyOrdered: number;
  qtyShipped: number;
  unitPrice: number;
  extended: number;
}

export interface ParsedInvoice {
  vendorName: string | null;
  invoiceNo: string | null;
  date: string | null; // YYYY-MM-DD
  poNumber: string | null;
  total: number | null;
  isCredit: boolean;
  lines: ParsedInvoiceLine[];
  warnings: string[];
}

const MONEY = /-?\$?\(?[\d,]+\.\d{2}\)?/;

export function parseMoney(raw: string | undefined | null): number | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s) || s.startsWith('-');
  const n = Number(s.replace(/[$,()\s-]/g, ''));
  if (!isFinite(n)) return null;
  return Math.round((negative ? -n : n) * 100) / 100;
}

export function normalizeDate(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    const month = Number(m[1]);
    const day = Number(m[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return null;
}

function detectVendor(text: string): string | null {
  if (/mc\s*lane/i.test(text)) return 'McLane';
  if (/brothers\s+produce/i.test(text)) return 'Brothers Produce';
  if (/produce/i.test(text)) return 'Local Produce';
  return null;
}

/** Item line: "<item#> <description> <qty ord> [<qty ship>] <unit price> <extended>" */
const LINE_RE =
  /^\s*(\d{3,10})\s+(.+?)\s+(\d+(?:\.\d+)?)\s+(?:(\d+(?:\.\d+)?)\s+)?(?:[A-Z]{1,3}-?\d*[A-Z]{0,3}\s+)?\$?(-?[\d,]+\.\d{2,4})\s+\$?(-?[\d,]+\.\d{2})\s*$/;

export function parseInvoiceText(text: string): ParsedInvoice {
  const warnings: string[] = [];
  const clean = (text || '').replace(/\r/g, '');
  const lines = clean.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

  const vendorName = detectVendor(clean);
  const isCredit = /credit\s*(memo|note)/i.test(clean);

  const invoiceNoMatch =
    clean.match(/invoice\s*(?:no\.?|number|num|#)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,})/i) ||
    clean.match(/(?:credit\s*memo|document)\s*(?:no\.?|number|#)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,})/i);
  const invoiceNo = invoiceNoMatch ? invoiceNoMatch[1].toUpperCase() : null;

  const dateMatch =
    clean.match(/(?:invoice|ship|delivery)?\s*date\s*[:#]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})/i) ||
    clean.match(/(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})/);
  const date = dateMatch ? normalizeDate(dateMatch[1]) : null;

  const poMatch = clean.match(/P\.?O\.?\s*(?:no\.?|number|#)?\s*[:#]?\s*([A-Z0-9-]{3,})/i);
  const poNumber = poMatch ? poMatch[1].toUpperCase() : null;

  // Prefer the most specific total label; take the last occurrence (summary is at the bottom).
  let total: number | null = null;
  const totalLabels = [
    /(?:invoice\s+total|total\s+invoice|amount\s+due|total\s+due|balance\s+due|grand\s+total)\s*[:$]?\s*(-?\$?\(?[\d,]+\.\d{2}\)?)/gi,
    /^\s*total\s*[:$]?\s*(-?\$?\(?[\d,]+\.\d{2}\)?)\s*$/gim,
  ];
  for (const re of totalLabels) {
    let m: RegExpExecArray | null;
    let last: string | null = null;
    while ((m = re.exec(clean)) !== null) last = m[1];
    if (last) {
      total = parseMoney(last);
      break;
    }
  }

  const items: ParsedInvoiceLine[] = [];
  for (const line of lines) {
    if (/total|subtotal|tax|freight|fuel/i.test(line) && !/^\d{3,10}\s/.test(line)) continue;
    const m = line.match(LINE_RE);
    if (!m) continue;
    const qtyOrdered = Number(m[3]);
    const qtyShipped = m[4] !== undefined ? Number(m[4]) : qtyOrdered;
    const unitPrice = parseMoney(m[5]) ?? 0;
    const extended = parseMoney(m[6]) ?? 0;
    items.push({
      vendorItemNo: m[1],
      description: m[2].trim(),
      qtyOrdered,
      qtyShipped,
      unitPrice,
      extended,
    });
  }

  if (!invoiceNo) warnings.push('Invoice number not found — enter it before posting.');
  if (!date) warnings.push('Invoice date not found — enter it before posting.');
  if (items.length === 0) warnings.push('No item lines were recognized; only the header was read.');
  const lineSum = Math.round(items.reduce((a, l) => a + l.extended, 0) * 100) / 100;
  if (total === null && items.length) {
    total = lineSum;
    warnings.push('Invoice total not found; using the sum of item lines.');
  }
  if (total === null) warnings.push('Invoice total not found — enter it before posting.');
  if (total !== null && items.length && Math.abs(Math.abs(total) - lineSum) > 0.05) {
    warnings.push(
      `Item lines add up to $${lineSum.toFixed(2)} but the invoice total is $${Math.abs(total).toFixed(2)} (difference may be tax, freight or unread lines).`,
    );
  }

  return { vendorName, invoiceNo, date, poNumber, total: total === null ? null : Math.abs(total), isCredit: isCredit || (total ?? 0) < 0, lines: items, warnings };
}

/** Minimal RFC-4180 CSV reader (quoted fields, escaped quotes, CRLF). */
export function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = (text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const HEADER_ALIASES: Record<string, string[]> = {
  vendorItemNo: ['itemno', 'item', 'itemnumber', 'vendoritemno', 'sku', 'item#', 'productno'],
  description: ['description', 'desc', 'itemdescription', 'product'],
  qtyOrdered: ['qtyordered', 'ordered', 'qtyord', 'qty', 'quantity'],
  qtyShipped: ['qtyshipped', 'shipped', 'qtyship'],
  unitPrice: ['unitprice', 'price', 'caseprice', 'cost'],
  extended: ['extended', 'extendedprice', 'ext', 'amount', 'linetotal', 'total'],
  invoiceNo: ['invoiceno', 'invoice', 'invoicenumber', 'invoice#'],
  date: ['date', 'invoicedate'],
  vendorName: ['vendor', 'vendorname', 'supplier'],
};

/**
 * CSV with a header row. Columns are matched loosely (e.g. "Item #", "Qty
 * Shipped", "Ext Price"). Invoice number, date and vendor may be columns on
 * the first data row or supplied separately by the caller.
 */
export function parseInvoiceCsv(text: string): ParsedInvoice {
  const warnings: string[] = [];
  const rows = readCsv(text);
  if (rows.length < 2) {
    return { vendorName: null, invoiceNo: null, date: null, poNumber: null, total: null, isCredit: false, lines: [], warnings: ['The CSV has no data rows.'] };
  }
  const header = rows[0].map((h) => h.toLowerCase().replace(/[^a-z#]/g, ''));
  const col: Record<string, number> = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = header.findIndex((h) => aliases.includes(h));
    if (idx >= 0) col[key] = idx;
  }
  if (col.extended === undefined && col.unitPrice === undefined) {
    warnings.push('No price or extended-amount column found (expected e.g. "Unit Price" or "Extended").');
  }

  const get = (r: string[], k: string) => (col[k] !== undefined ? (r[col[k]] ?? '').trim() : '');
  const lines: ParsedInvoiceLine[] = [];
  for (const r of rows.slice(1)) {
    const desc = get(r, 'description');
    const itemNo = get(r, 'vendorItemNo');
    if (!desc && !itemNo) continue;
    const qtyOrdered = Number(get(r, 'qtyOrdered') || get(r, 'qtyShipped') || 0) || 0;
    const qtyShipped = Number(get(r, 'qtyShipped') || get(r, 'qtyOrdered') || 0) || 0;
    const unitPrice = parseMoney(get(r, 'unitPrice')) ?? 0;
    let extended = parseMoney(get(r, 'extended'));
    if (extended === null) extended = Math.round(qtyShipped * unitPrice * 100) / 100;
    lines.push({ vendorItemNo: itemNo || null, description: desc || itemNo, qtyOrdered, qtyShipped, unitPrice, extended });
  }
  const first = rows[1];
  const total = Math.round(lines.reduce((a, l) => a + l.extended, 0) * 100) / 100;
  const invoiceNo = get(first, 'invoiceNo') || null;
  const date = normalizeDate(get(first, 'date'));
  if (!lines.length) warnings.push('No item rows were found in the CSV.');
  return {
    vendorName: get(first, 'vendorName') || null,
    invoiceNo: invoiceNo ? invoiceNo.toUpperCase() : null,
    date,
    poNumber: null,
    total: Math.abs(total),
    isCredit: total < 0,
    lines,
    warnings,
  };
}

export { MONEY };
