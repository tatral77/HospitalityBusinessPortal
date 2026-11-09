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
  extendedPrice: number;
  exceptionCode: string | null;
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

function parseLines(text: string, docType: 'INVOICE' | 'CREDIT_MEMO'): McLaneLine[] {
  const lines: McLaneLine[] = [];
  const qty = docType === 'CREDIT_MEMO' ? String.raw`-?\d+-?` : String.raw`-?\d+`;
  const rowRe = new RegExp(String.raw`^\s*(${qty})\s+(${qty})\s*([A-Z]{1,3})\s+(\S+)\s+(.+?)\s{2,}.*?(\S+)\s*$`);
  const exRe = new RegExp(`\\b(${EXCEPTION_CODES.join('|')})\\b`);
  let lineNo = 0;
  for (const rawLine of text.split('\n')) {
    const m = rawLine.replace(/\r$/, '').match(rowRe);
    if (!m) continue;
    const [, qtyOrderedStr, qtyShippedStr, um, itemNumber, description, lastToken] = m;
    if (!/^[A-Z0-9]+$/.test(itemNumber)) continue;
    if (!isMoneyToken(lastToken)) continue;
    const ex = description.match(exRe);
    const signed = (s: string) => Number(s.replace('-', '')) * (s.endsWith('-') || s.startsWith('-') ? -1 : 1);
    lineNo++;
    lines.push({
      lineNo,
      itemNumber,
      description: description.trim(),
      qtyOrdered: qtyOrderedStr ? signed(qtyOrderedStr) : null,
      qtyShipped: qtyShippedStr ? signed(qtyShippedStr) : null,
      unitOfMeasure: um,
      extendedPrice: parseAccountingMoney(lastToken),
      exceptionCode: ex ? ex[1] : null,
    });
  }
  return lines;
}
