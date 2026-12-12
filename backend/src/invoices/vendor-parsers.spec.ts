import { readFileSync } from 'fs';
import { join } from 'path';
import { pdfToLayoutText, pdftotextAvailable } from './pdf-text.util';
import { looksLikeMcLane, mclaneCostGroups, parseMcLaneText } from './mclane-parser';
import { parseProduceText } from './produce-parser';

// Real invoices from the previous HospitalityWebSite app's test fixtures.
const FIXTURES = join(__dirname, '..', '..', 'test', 'fixtures');
const text = (file: string) => pdfToLayoutText(readFileSync(join(FIXTURES, file)));

describe('McLane and produce parsers on real invoices', () => {
  beforeAll(async () => {
    if (!(await pdftotextAvailable())) {
      throw new Error('pdftotext is required for these tests (install Poppler or Git for Windows).');
    }
  });

  // Expected values verified to the cent in the previous app.
  const mclane = [
    { file: '05_Aug_2026.pdf', invoiceNumber: '82523944', date: '2026-08-05', total: 6927.73, food: 5963.64, nonFood: 942.02, misc: 22.07 },
    { file: '2_sept_2026.pdf', invoiceNumber: '82765515', date: '2026-09-02', total: 8686.89, food: 8020.83, nonFood: 695.04, misc: -28.98 },
    { file: '9_sept_2026.pdf', invoiceNumber: '82822063', date: '2026-09-09', total: 7922.49, food: 6879.75, nonFood: 1069.3, misc: -26.56 },
    { file: '10_Sept_2026.pdf', invoiceNumber: '82842405', date: '2026-09-10', total: -20.22, food: 0, nonFood: -20.39, misc: 0.17 },
  ];

  it.each(mclane)('reads $file to the cent', async ({ file, invoiceNumber, date, total, food, nonFood, misc }) => {
    const t = await text(file);
    expect(looksLikeMcLane(t)).toBe(true);
    const p = parseMcLaneText(t);
    expect(p.invoiceNumber).toBe(invoiceNumber);
    expect(p.invoiceDate.toISOString().slice(0, 10)).toBe(date);
    expect(p.storeUnitNumber).toBe('7916');
    expect(p.accountTotals.total).toBeCloseTo(total, 2);
    expect(p.glSummary.length).toBeGreaterThan(0);
    expect(p.lines.length).toBeGreaterThan(0);
    const g = mclaneCostGroups(p.glSummary);
    expect(g.food).toBeCloseTo(food, 2);
    expect(g.nonFood).toBeCloseTo(nonFood, 2);
    expect(g.misc).toBeCloseTo(misc, 2);
  });

  it.each(mclane.slice(0, 3))('captures item lines with unit price, UOM and GL category for $file', async ({ file, food }) => {
    const p = parseMcLaneText(await text(file));
    const priced = p.lines.filter((l) => l.unitPrice !== null);
    expect(priced.length / p.lines.length).toBeGreaterThan(0.9);
    expect(p.lines.every((l) => l.unitOfMeasure)).toBe(true);
    // Most lines get a McLane GL code, and most GL groups add up to McLane's own GL amounts.
    expect(p.lines.filter((l) => l.costGroup).length / p.lines.length).toBeGreaterThan(0.95);
    expect(p.glMatch.reconciled / p.glMatch.groups).toBeGreaterThan(0.6);
    const lineFood = p.lines.filter((l) => l.costGroup === 'FOOD').reduce((a, l) => a + l.extendedPrice, 0);
    // Line-level food stays within 10% of the GL summary's food total (a few lines are unreadable in the PDF).
    expect(Math.abs(lineFood - food) / food).toBeLessThan(0.1);
  });

  it('links the credit memo to its original invoice', async () => {
    const p = parseMcLaneText(await text('10_Sept_2026.pdf'));
    expect(p.docType).toBe('CREDIT_MEMO');
    expect(p.originalInvoiceNumber).toBe('82822063');
  });

  it('keeps the unlabeled GL code 9999 on the 5 Aug invoice', async () => {
    const p = parseMcLaneText(await text('05_Aug_2026.pdf'));
    const row = p.glSummary.find((r) => r.code === '9999');
    expect(row).toBeDefined();
    expect(row!.name).toBe('');
    expect(row!.total).toBeCloseTo(47.95, 2);
  });

  it('reads the produce invoice: 14 lines totalling $336.02 for store #7631', async () => {
    const t = await text('produce_order_invoice.pdf');
    expect(looksLikeMcLane(t)).toBe(false);
    const p = parseProduceText(t);
    expect(p.invoiceNumber).toBe('5825497');
    expect(p.storeUnitNumber).toBe('7631');
    expect(p.lines).toHaveLength(14);
    expect(p.total).toBeCloseTo(336.02, 2);
    expect(p.lines.find((l) => l.itemNumber === 'FC')!.extendedPrice).toBeCloseTo(6.75, 2);
  });
});
