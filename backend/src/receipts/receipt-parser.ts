/**
 * Reads the useful fields from the text of a small, computer-printed receipt
 * or bill (grocery, hardware store, office supply, service invoice): who it is
 * from, the date, the total, tax, item lines and how it was paid. The text
 * comes from a text PDF or from OCR of a photo, so every field is a best
 * guess that the person confirms before saving the paid out.
 */

export interface ReceiptItem {
  description: string;
  amount: number;
}

export interface ParsedReceipt {
  merchant: string | null;
  date: string | null; // YYYY-MM-DD
  total: number | null;
  subtotal: number | null;
  tax: number | null;
  receiptNo: string | null;
  paymentMethod: string | null;
  items: ReceiptItem[];
  suggestedNatureCode: string | null;
  warnings: string[];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const AMOUNT = String.raw`\$?\s*(\d{1,3}(?:[,\s]\d{3})*[.,]\d{2}|\d+[.,]\d{2})`;

function money(raw: string): number {
  // OCR often reads "1,234.56" as "1 234.56" or "12,34"; normalize to a dot decimal.
  const s = raw.replace(/\$/g, '').replace(/\s/g, '');
  const m = s.match(/^(\d+(?:,\d{3})*)[.,](\d{2})$/);
  if (!m) return Number(s.replace(/,/g, ''));
  return Number(m[1].replace(/,/g, '') + '.' + m[2]);
}

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function findDate(text: string): string | null {
  let m = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (m) return iso(+m[3], +m[1], +m[2]);
  m = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (m) return iso(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  m = text.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{4})\b/i);
  if (m) return iso(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  return null;
}

/** Keywords that point to a paid-out nature (codes as seeded in PaidOutNature). */
const NATURE_HINTS: { code: string; words: RegExp }[] = [
  { code: 'LANDSCAPING', words: /\b(lawn|mow(ing)?|landscap\w*|tree|grass|yard)\b/i },
  { code: 'MAINTENANCE', words: /\b(home depot|lowe'?s|ace hardware|hardware|plumb\w*|electric\w*|repair|hvac|auto ?zone|o'?reilly|paint|lumber|pvc|fitting|valve|bulb)\b/i },
  { code: 'OFFICE_SUPPLY', words: /\b(office ?depot|office ?max|staples|toner|ink|printer|copy paper|pens?|binder|envelopes?|stapler)\b/i },
  {
    code: 'FOOD_PAID_OUT',
    words: /\b(h-?e-?b|kroger|walmart|wal-mart|sam'?s club|costco|aldi|brookshire|albertsons|safeway|grocery|produce|lemons?|limes?|milk|eggs|cheese|bread|tomato\w*|lettuce|onions?|potato\w*|bananas?|strawberr\w*|sour cream|butter|meat|chicken|bacon|syrup)\b/i,
  },
  { code: 'NON_FOOD', words: /\b(dollar general|dollar tree|family dollar|cleaner|bleach|towels?|napkins?|gloves|trash bags?|detergent|soap|sanitizer|foil|cups?|lids)\b/i },
];

const SKIP_LINE = /\b(sub-?total|total|tax|change|cash|tender|visa|master\s*card|mastercard|amex|american express|discover|debit|credit|card|balance|amount due|savings|you saved|auth|approval|ref(erence)?|account|acct|items? sold|thank)\b/i;

export function parseReceiptText(text: string): ParsedReceipt {
  const warnings: string[] = [];
  const lines = (text || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/[|]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // Merchant: first line with real words that isn't an address, phone or date.
  const merchant =
    lines
      .slice(0, 6)
      .find(
        (l) =>
          /[a-z]{3,}/i.test(l) &&
          !/^\d/.test(l) &&
          !/\b(receipt|invoice|welcome|customer copy|store #|tel|phone|www\.|http)\b/i.test(l) &&
          !/\(\d{3}\)|\d{3}[-.]\d{3}[-.]\d{4}/.test(l) &&
          !findDate(l),
      ) || null;

  const date = findDate(text);
  if (!date) warnings.push('No date found on the receipt.');

  // Totals: prefer the last "total" line that is not a subtotal/tax/savings line.
  const amountAtEnd = new RegExp(`${AMOUNT}\\s*-?\\s*$`);
  let total: number | null = null;
  let subtotal: number | null = null;
  let tax: number | null = null;
  for (const l of lines) {
    const m = l.match(amountAtEnd);
    if (!m) continue;
    const v = money(m[1]);
    if (/\bsub-?\s?total\b/i.test(l)) subtotal = v;
    else if (/\b(sales\s+)?tax\b/i.test(l) && !/\btotal\b/i.test(l)) tax = (tax || 0) + v;
    else if (/\b(grand total|total due|amount due|balance due|total amount|amount|total)\b/i.test(l) && !/\b(savings|saved|items?|qty|discount|tips?)\b/i.test(l)) total = v;
  }
  if (total === null && subtotal !== null) total = Math.round((subtotal + (tax || 0)) * 100) / 100;
  if (total === null) {
    const all = lines.map((l) => l.match(amountAtEnd)).filter(Boolean).map((m) => money(m![1]));
    if (all.length) {
      total = Math.max(...all);
      warnings.push('No "Total" line found; the largest amount on the receipt was used.');
    } else {
      warnings.push('No amounts could be read from the receipt.');
    }
  }

  // Item lines: text followed by a price, excluding totals/payment lines.
  const items: ReceiptItem[] = [];
  for (const l of lines) {
    if (SKIP_LINE.test(l)) continue;
    const m = l.match(new RegExp(`^(.*?[A-Za-z].*?)\\s+${AMOUNT}\\s*[A-Z]{0,2}\\s*$`));
    if (!m) continue;
    const description = m[1].replace(/^\d+\s*[x@]?\s*/i, '').replace(/\s+\d+(\.\d+)?\s*(@|x)\s*$/i, '').trim();
    if (description.length < 2 || findDate(description)) continue;
    items.push({ description, amount: money(m[2]) });
  }
  if (subtotal !== null && items.length) {
    const sum = Math.round(items.reduce((a, i) => a + i.amount, 0) * 100) / 100;
    if (Math.abs(sum - subtotal) > 0.05) {
      warnings.push(`Item lines add up to $${sum.toFixed(2)} but the subtotal is $${subtotal.toFixed(2)} — some lines may not have been read.`);
    }
  }

  const receiptNo =
    (text.match(/\b(?:receipt|invoice|inv|trans(?:action)?|order|ticket|ref)\s*(?:#|no\.?|num(?:ber)?)?\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,})\b/i) || [])[1] || null;
  const paymentMethod = /\bcash\b/i.test(text)
    ? 'Cash'
    : /\b(visa|master\s*card|mastercard|amex|american express|discover|debit|credit)\b/i.test(text)
      ? 'Card'
      : null;

  const haystack = `${merchant || ''}\n${items.map((i) => i.description).join('\n')}`;
  const suggestedNatureCode = NATURE_HINTS.find((h) => h.words.test(haystack))?.code || null;

  return { merchant, date, total, subtotal, tax: tax === null ? null : Math.round(tax * 100) / 100, receiptNo, paymentMethod, items, suggestedNatureCode, warnings };
}
