import { findDate, parseReceiptText } from './receipt-parser';

describe('receipt parser', () => {
  it('reads dates in common receipt formats', () => {
    expect(findDate('11/05/2026 09:42')).toBe('2026-11-05');
    expect(findDate('Date: 11/5/26')).toBe('2026-11-05');
    expect(findDate('2026-11-05')).toBe('2026-11-05');
    expect(findDate('Nov 5, 2026')).toBe('2026-11-05');
    expect(findDate('5 November 2026')).toBe('2026-11-05');
    expect(findDate('no date here')).toBeNull();
  });

  it('reads a grocery receipt and suggests Food Paid out', () => {
    const r = parseReceiptText(
      [
        'H-E-B BRENHAM',
        '2101 S DAY ST',
        '11/05/2026 09:42 AM',
        'LEMONS 2LB BAG 4.98',
        'SOUR CREAM 16OZ 3.47',
        'SUBTOTAL 8.45',
        'TAX 0.00',
        'TOTAL 8.45',
        'CASH 10.00',
        'CHANGE 1.55',
        'RECEIPT # 0458-2291',
      ].join('\n'),
    );
    expect(r).toMatchObject({ merchant: 'H-E-B BRENHAM', date: '2026-11-05', total: 8.45, subtotal: 8.45, paymentMethod: 'Cash', receiptNo: '0458-2291' });
    expect(r.items.map((i) => i.description)).toEqual(['LEMONS 2LB BAG', 'SOUR CREAM 16OZ']);
    expect(r.suggestedNatureCode).toBe('FOOD_PAID_OUT');
    expect(r.warnings).toHaveLength(0);
  });

  it('prefers TOTAL over SUBTOTAL and adds tax when only a subtotal is printed', () => {
    expect(parseReceiptText('Shop\nSUBTOTAL 10.00\nSALES TAX 0.83\nTOTAL 10.83\nVISA 10.83').total).toBe(10.83);
    expect(parseReceiptText('Shop\nWidget 10.00\nSUBTOTAL 10.00\nTAX 0.83').total).toBe(10.83);
  });

  it('falls back to the largest amount with a warning', () => {
    const r = parseReceiptText('Lawn Pros\nMowing front lot 75.00\nEdging 15.00');
    expect(r.total).toBe(75);
    expect(r.warnings.join(' ')).toMatch(/largest amount/);
    expect(r.suggestedNatureCode).toBe('LANDSCAPING');
  });
});
