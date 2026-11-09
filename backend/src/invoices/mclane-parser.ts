/**
 * McLane Foodservice invoice / credit memo parser, ported from the previous
 * HospitalityWebSite app (server/src/invoices/mclane-parser.service.ts),
 * where it was verified to the cent against real McLane PDFs. Input is the
 * text from `pdftotext -layout`.
 *
 * Totals come from the "Customer Account Summary" block (GL code rows and
 * the "Account Totals" row) — the one reliably tabular part of this form.
 * Line items are best-effort: the form wraps each line's GL/pack cell onto a
 * trailing row that is not kept aligned, so per-line GL is not attempted.
 */

export interface McLaneGlRow {
  code: string;
  name: string;
  amount: number;
  tax: number;
  total: number;
}

export interface McLaneLine {
  lineNo: number;
  itemNumber: string;
  description: string;
  qtyOrdered: number | null;
  qtyShipped: number | null;
  unitOfMeasure: string | null;
  unitPrice: number | null;
  extendedPrice: number;
  exceptionCode: string | null;
  /** McLane GL code, assigned by matching lines to the GL summary (null when it could not be matched). */
  glCode: string | null;
  costGroup: 'FOOD' | 'NON_FOOD' | 'MISC' | null;
  /** Index of the text line the item was read from (internal). */
  textLine?: number;
}

export interface ParsedMcLaneInvoice {
  docType: 'INVOICE' | 'CREDIT_MEMO';
  invoiceNumber: string;
  orderNumber: string | null;
  poNumber: string | null;
  customerNumber: string | null;
  storeUnitNumber: string | null;
  invoiceDate: Date;
  dueDate: Date | null;
  deliveryDate: Date | null;
  termsDays: number | null;
  billToEntityName: string | null;
  originalInvoiceNumber: string | null;
  originalInvoiceDate: Date | null;
  lines: McLaneLine[];
  glSummary: McLaneGlRow[];
  accountTotals: { amount: number; tax: number; total: number };
  /** How many GL groups of item lines added up exactly to McLane's GL amount. */
  glMatch: { reconciled: number; groups: number };
}

/** McLane prints negative amounts with a trailing minus ("25.67-"), never a leading one. */
export function parseAccountingMoney(token: string): number {
  const trimmed = token.trim();
  const negative = trimmed.endsWith('-');
  const digits = (negative ? trimmed.slice(0, -1) : trimmed).replace(/,/g, '');
  const value = Number(digits);
  if (!Number.isFinite(value)) throw new Error(`Not a valid accounting-style amount: "${token}"`);
  return negative ? -value : value;
}

const MONEY_TOKEN_RE = /^(?:\d{1,3}(?:,\d{3})*\.\d{2}-?|\.\d{2}-?)$/;

export function isMoneyToken(token: string): boolean {
  return MONEY_TOKEN_RE.test(token.trim());
}

function parseMMDDYY(s: string): Date {
  const [mm, dd, yy] = s.split('/').map(Number);
  const year = yy < 70 ? 2000 + yy : 1900 + yy;
  return new Date(Date.UTC(year, mm - 1, dd, 12));
}

/** McLane exception codes on lines, mapped to this app's credit reason codes (FR-2.06). */
export const MCLANE_EXCEPTION_REASONS: Record<string, string> = {
  ADO: 'Add On',
  DMG: 'Damaged',
  REF: 'Refusal',
  RRS: 'Route Return Shortage',
  SPG: 'Spoilage',
  SRT: 'Shortage',
  WHE: 'Mispick',
};
const EXCEPTION_CODES = Object.keys(MCLANE_EXCEPTION_REASONS);

/** McLane's own GL codes (Customer Account Summary) and their cost group. */
export const MCLANE_GL_COST_GROUPS: Record<string, 'FOOD' | 'NON_FOOD' | 'MISC'> = {
  '5012': 'FOOD', '5013': 'FOOD', '5015': 'FOOD', '5022': 'FOOD', '5032': 'FOOD', '5033': 'FOOD',
  '5034': 'FOOD', '5035': 'FOOD', '5036': 'FOOD', '5037': 'FOOD', '5038': 'FOOD', '5039': 'FOOD',
  '5042': 'FOOD', '5043': 'FOOD', '5052': 'FOOD', '5062': 'FOOD', '5063': 'FOOD', '5072': 'FOOD',
  '5082': 'FOOD', '5084': 'FOOD', '5085': 'FOOD', '5086': 'FOOD', '5087': 'FOOD', '5094': 'FOOD',
  '5095': 'FOOD', '5097': 'FOOD',
  '6112': 'NON_FOOD', '6122': 'NON_FOOD', '6142': 'NON_FOOD', '6212': 'NON_FOOD', '6412': 'NON_FOOD',
  '9998': 'MISC', '9999': 'MISC', '9100': 'MISC',
};

export function mclaneCostGroups(glSummary: McLaneGlRow[]) {
  let food = 0;
  let nonFood = 0;
  let misc = 0;
  const unknownCodes: string[] = [];
  for (const row of glSummary) {
    const group = MCLANE_GL_COST_GROUPS[row.code];
    if (!group) unknownCodes.push(row.code);
    if (group === 'FOOD') food += row.total;
    else if (group === 'NON_FOOD') nonFood += row.total;
    else misc += row.total;
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { food: r(food), nonFood: r(nonFood), misc: r(misc), unknownCodes };
}

export function looksLikeMcLane(text: string): boolean {
  return /INVOICE NUMBER\s+\d+/.test(text) && /Customer Account Summary/.test(text);
}

export function parseMcLaneText(text: string): ParsedMcLaneInvoice {
  const head = text.slice(0, text.indexOf('\n', 200) + 1) || text.slice(0, 400);
  const docType: 'INVOICE' | 'CREDIT_MEMO' = /\bCredit Memo\b/.test(head) ? 'CREDIT_MEMO' : 'INVOICE';

  const one = (re: RegExp) => {
    const m = text.match(re);
    return m ? m[1] : null;
  };
  const invoiceNumber = one(/INVOICE NUMBER\s+(\d+)/);
  const orderNumber = one(/\bORDER NUMBER\s+(\d+)/);
  const poNumber = one(/\bPO\s+(\d+)/);
  const customerNumber = one(/\bCUSTOMER\s+(\d+)/);
  const storeUnitNumber = one(/^S\s+\d+\s+\((\d+)\)/m);
  const invoiceDateStr = one(/INVOICE DATE\s+(\d{2}\/\d{2}\/\d{2})/);
  const dueDateStr = one(/\bDUE DATE\s+(\d{2}\/\d{2}\/\d{2})/);
  const deliveryDateStr = one(/DELIVERY DATE\s+(\d{2}\/\d{2}\/\d{2})/);
  const termsDaysStr = one(/TERMS\s+Net\s+(\d+)\s+Days/);
  const billToRaw = one(/\n\s*B\s*\n\s*I\s+(.+?)\s*\n/);
  // "I HRSA LLC" can share a physical line with the next column, separated by 2+ spaces.
  const billToEntityName = billToRaw ? billToRaw.split(/\s{2,}/)[0].trim() : null;

  let originalInvoiceNumber: string | null = null;
  let originalInvoiceDate: Date | null = null;
  const orig = text.match(/ORIG INV\/DT:\s*(\d+)\s+(\d{2}\/\d{2}\/\d{2})/);
  if (orig) {
    originalInvoiceNumber = orig[1];
    originalInvoiceDate = parseMMDDYY(orig[2]);
  }

  if (!invoiceNumber) throw new Error('Could not find INVOICE NUMBER in the PDF — is this a McLane invoice?');
  if (!invoiceDateStr) throw new Error('Could not find INVOICE DATE in the McLane PDF.');

  const { glSummary, accountTotals } = parseGlSummary(text);
  const lines = parseLines(text, docType);
  const glMatch = assignGlCodes(text, lines, glSummary);

  return {
    docType,
    invoiceNumber,
    orderNumber,
    poNumber,
    customerNumber,
    storeUnitNumber,
    invoiceDate: parseMMDDYY(invoiceDateStr),
    dueDate: dueDateStr ? parseMMDDYY(dueDateStr) : null,
    deliveryDate: deliveryDateStr ? parseMMDDYY(deliveryDateStr) : null,
    termsDays: termsDaysStr ? Number(termsDaysStr) : null,
    billToEntityName,
    originalInvoiceNumber,
    originalInvoiceDate,
    lines,
    glSummary,
    accountTotals,
    glMatch,
  };
}

/**
 * Rows between "Customer Account Summary" and "Account Totals". Lines that
 * don't fit the strict pattern (page-break headers that pdftotext inserts
 * mid-block) are skipped.
 */
function parseGlSummary(text: string) {
  const startIdx = text.indexOf('Customer Account Summary');
  if (startIdx === -1) throw new Error('Could not find the "Customer Account Summary" block in the McLane PDF.');
  const totalsIdx = text.indexOf('Account Totals', startIdx);
  if (totalsIdx === -1) throw new Error('Found "Customer Account Summary" but no "Account Totals" after it.');
  const totalsLineEnd = text.indexOf('\n', totalsIdx);
  const block = text.slice(startIdx, totalsLineEnd === -1 ? text.length : totalsLineEnd);

  const rows: McLaneGlRow[] = [];
  let accountTotals: { amount: number; tax: number; total: number } | null = null;
  for (const rawLine of block.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const tokens = line.split(/\s{2,}/).map((t) => t.trim());
    const money = tokens.filter(isMoneyToken);
    if (money.length < 2 || money.length > 3) continue;
    const [amountTok, taxTok, totalTok] = money.length === 3 ? money : [money[0], null, money[1]];
    const amount = parseAccountingMoney(amountTok);
    const tax = taxTok ? parseAccountingMoney(taxTok) : 0;
    const total = parseAccountingMoney(totalTok as string);
    if (/^Account Totals$/i.test(tokens[0] ?? '') || line.startsWith('Account Totals')) {
      accountTotals = { amount, tax, total };
      break;
    }
    const codeMatch = tokens[0]?.match(/^(\d{3,4})\s*(.*)$/);
    if (!codeMatch) continue;
    rows.push({ code: codeMatch[1], name: codeMatch[2].trim(), amount, tax, total });
  }
  if (!accountTotals) throw new Error('Could not read the "Account Totals" row of the McLane invoice.');
  return { glSummary: rows, accountTotals };
}

/** Item rows look like "1 1 CA 211990 APPLE CRISP ..." or, for misc charges, "1-EA 089036 Prompt Pay ...". */
const ITEM_ROW_RE = /^\s*-?\d+-?\s*(?:-?\d+-?\s*)?[A-Z]{1,3}\s+(\d{5,7})\s+\S/;

function parseLines(text: string, docType: 'INVOICE' | 'CREDIT_MEMO'): McLaneLine[] {
  const lines: McLaneLine[] = [];
  const qty = String.raw`-?\d+-?`;
  // Second quantity is absent on misc-charge rows; taxable (non-food) lines end with a "Y" flag.
  const rowRe = new RegExp(
    String.raw`^\s*(${qty})\s*(?:(${qty})\s*)?([A-Z]{1,3})\s+(\d{5,7})\s+(.+?)\s{2,}.*?(\S+)(?:\s+[YN])?\s*$`,
  );
  const exRe = new RegExp(`\\b(${EXCEPTION_CODES.join('|')})\\b`);
  const signed = (s: string) => Number(s.replace(/-/g, '')) * (s.endsWith('-') || s.startsWith('-') ? -1 : 1);
  let lineNo = 0;
  const textLines = text.split('\n');
  for (let i = 0; i < textLines.length; i++) {
    const rawLine = textLines[i].replace(/\r$/, '');
    const m = rawLine.match(rowRe);
    if (!m) continue;
    const [, qtyOrderedStr, qtyShippedStr, um, itemNumber, description, lastToken] = m;
    if (!isMoneyToken(lastToken)) continue;
    const ex = description.match(exRe);
    // The unit price is the money column just before the extended price.
    const cols = rawLine.trim().replace(/\s+[YN]$/, '').split(/\s{2,}/);
    const money = cols.filter((c) => isMoneyToken(c));
    const extendedPrice = parseAccountingMoney(lastToken);
    const shipped = qtyShippedStr ?? qtyOrderedStr;
    const shippedQty = shipped ? Math.abs(signed(shipped)) : 0;
    // Where the unit-price column did not survive text extraction, derive it from extended / shipped.
    const unitPrice =
      money.length >= 2
        ? Math.abs(parseAccountingMoney(money[money.length - 2]))
        : shippedQty
          ? Math.round((Math.abs(extendedPrice) / shippedQty) * 100) / 100
          : null;
    lineNo++;
    lines.push({
      lineNo,
      itemNumber,
      description: description.trim(),
      qtyOrdered: qtyOrderedStr ? signed(qtyOrderedStr) : null,
      qtyShipped: shipped ? signed(shipped) : null,
      unitOfMeasure: um,
      unitPrice,
      extendedPrice,
      exceptionCode: ex ? ex[1] : null,
      glCode: null,
      costGroup: null,
      textLine: i,
    });
  }
  void docType;
  return lines;
}

/**
 * Give each line its McLane GL code (and so FOOD / NON_FOOD / MISC).
 *
 * The form prints every item's GL label ("5012 CAKES & DESSERTS") somewhere
 * after the item, in the same order as the items (lines are sorted by GL code,
 * "INV SORT: GL/ITEM DESC"), but not on the item's own row. So: count each GL
 * code's labels to get the size of its group of consecutive items, then split
 * the items into those groups. Where the label count is off by one or two
 * (a label wrapped onto a page break), the boundary that makes the group's
 * total equal McLane's own GL amount wins. Returns how many GL groups matched
 * McLane's GL amount exactly; lines are only tagged when the split is sound.
 */
export function assignGlCodes(text: string, lines: McLaneLine[], glSummary: McLaneGlRow[]): { reconciled: number; groups: number } {
  const cut = text.indexOf('Customer Account Summary');
  const body = cut === -1 ? text : text.slice(0, cut);
  const named = glSummary.filter((r) => r.name);
  if (!named.length || !lines.length) return { reconciled: 0, groups: 0 };

  // Every item row in document order (some have no readable price), and every GL label in document order.
  const textLines = body.split('\n');
  const items: { line: McLaneLine | null }[] = [];
  const lineByText = new Map(lines.map((l) => [l.textLine, l]));
  const labelCodes: string[] = [];
  for (let i = 0; i < textLines.length; i++) {
    const raw = textLines[i];
    if (ITEM_ROW_RE.test(raw)) items.push({ line: lineByText.get(i) ?? null });
    const hits: [number, string][] = [];
    for (const r of named) {
      const label = `${r.code} ${r.name}`;
      let at = raw.indexOf(label);
      while (at >= 0) {
        hits.push([at, r.code]);
        at = raw.indexOf(label, at + 1);
      }
    }
    hits.sort((a, b) => a[0] - b[0]).forEach((h) => labelCodes.push(h[1]));
  }

  // Pair the i-th item with the i-th label. If the counts differ by one or two
  // (a label or an item row split across a page break), drop the extra
  // label(s) or item(s) at the positions that make the most GL rows add up to
  // McLane's own GL amount to the cent.
  const N = items.length;
  const L = labelCodes.length;
  const diff = L - N;
  if (Math.abs(diff) > 2 || N === 0) return { reconciled: 0, groups: named.length };

  const near = (a: number, b: number) => Math.abs(a - b) <= 0.01;
  const rowsWithAmount = glSummary.filter((r) => Math.abs(r.amount) > 0.004);
  const score = (codes: (string | null)[]) => {
    const sums = new Map<string, number>();
    const priced = new Map<string, boolean>();
    codes.forEach((c, i) => {
      if (!c) return;
      const l = items[i].line;
      if (l) sums.set(c, (sums.get(c) || 0) + l.extendedPrice);
      else priced.set(c, false);
    });
    return rowsWithAmount.filter((r) => priced.get(r.code) !== false && sums.has(r.code) && near(sums.get(r.code)!, r.amount)).length;
  };
  const withoutLabels = (skip: number[]) => labelCodes.filter((_, j) => !skip.includes(j));
  const codesSkippingItems = (skip: number[]) => {
    const out: (string | null)[] = [];
    let j = 0;
    for (let i = 0; i < N; i++) out.push(skip.includes(i) ? null : labelCodes[j++] ?? null);
    return out;
  };

  let best: (string | null)[] = diff === 0 ? labelCodes.slice() : [];
  let bestScore = diff === 0 ? score(best) : -1;
  const pick = (codes: (string | null)[]) => {
    const sc = score(codes);
    if (sc > bestScore) {
      bestScore = sc;
      best = codes;
    }
  };
  if (diff === 1) for (let j = 0; j < L; j++) pick(withoutLabels([j]));
  if (diff === 2) for (let j = 0; j < L; j++) for (let k = j + 1; k < L; k++) pick(withoutLabels([j, k]));
  if (diff === -1) for (let i = 0; i < N; i++) pick(codesSkippingItems([i]));
  if (diff === -2) for (let i = 0; i < N; i++) for (let k = i + 1; k < N; k++) pick(codesSkippingItems([i, k]));

  best.forEach((code, i) => {
    const l = items[i].line;
    if (l && code) {
      l.glCode = code;
      l.costGroup = MCLANE_GL_COST_GROUPS[code] || 'MISC';
    }
  });
  return { reconciled: Math.max(bestScore, 0), groups: rowsWithAmount.length };
}
