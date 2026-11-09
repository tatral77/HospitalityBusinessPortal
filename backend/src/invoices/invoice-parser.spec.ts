import { normalizeDate, parseInvoiceCsv, parseInvoiceText, parseMoney, readCsv } from './invoice-parser';

describe('invoice parser', () => {
  it('parses money in common formats', () => {
    expect(parseMoney('$1,234.56')).toBe(1234.56);
    expect(parseMoney('(45.10)')).toBe(-45.1);
    expect(parseMoney('-12.00')).toBe(-12);
    expect(parseMoney('abc')).toBeNull();
  });

  it('normalizes dates', () => {
    expect(normalizeDate('11/5/2026')).toBe('2026-11-05');
    expect(normalizeDate('2026-11-05')).toBe('2026-11-05');
    expect(normalizeDate('11/05/26')).toBe('2026-11-05');
    expect(normalizeDate('13/40/2026')).toBeNull();
  });

  it('reads a McLane-style invoice text', () => {
    const text = `McLane Foodservice, Inc.
      Invoice No: 88123456   Invoice Date: 11/05/2026
      PO # 7916-45
      110234 BACON PRECOOKED 2/150CT 2 2 CA 54.20 108.40
      220981 PANCAKE MIX 6/5LB 1 1 CS 31.75 31.75
      330114 NAPKIN DISPENSER 6000CT 3 3 CA 22.00 66.00
      Invoice Total: $206.15`;
    const p = parseInvoiceText(text);
    expect(p.vendorName).toBe('McLane');
    expect(p.invoiceNo).toBe('88123456');
    expect(p.date).toBe('2026-11-05');
    expect(p.total).toBe(206.15);
    expect(p.lines).toHaveLength(3);
    expect(p.lines[0]).toMatchObject({ vendorItemNo: '110234', qtyShipped: 2, unitPrice: 54.2, extended: 108.4 });
    expect(p.warnings).toHaveLength(0);
  });

  it('flags a header-only invoice for review', () => {
    const p = parseInvoiceText('Brothers Produce\nInvoice # BP-5521\nDate 11/06/2026\nAmount Due $412.80');
    expect(p.vendorName).toBe('Brothers Produce');
    expect(p.invoiceNo).toBe('BP-5521');
    expect(p.total).toBe(412.8);
    expect(p.lines).toHaveLength(0);
    expect(p.warnings.join(' ')).toMatch(/No item lines/);
  });

  it('warns when lines do not add up to the total', () => {
    const p = parseInvoiceText('McLane\nInvoice No: 991\nDate: 2026-11-01\n110234 BACON 1 1 50.00 50.00\nTotal: 80.00');
    expect(p.warnings.join(' ')).toMatch(/add up to \$50\.00/);
  });

  it('reads quoted CSV fields', () => {
    expect(readCsv('a,"b, c","d ""e"""\r\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['1', '2', '3'],
    ]);
  });

  it('parses an invoice CSV with loose headers', () => {
    const csv = 'Invoice #,Date,Vendor,Item #,Description,Qty Shipped,Unit Price,Ext Price\n' +
      'INV-77,11/02/2026,McLane,110234,Bacon,2,54.20,108.40\n' +
      ',,,220981,Pancake Mix,1,31.75,\n';
    const p = parseInvoiceCsv(csv);
    expect(p.invoiceNo).toBe('INV-77');
    expect(p.date).toBe('2026-11-02');
    expect(p.vendorName).toBe('McLane');
    expect(p.lines).toHaveLength(2);
    expect(p.lines[1].extended).toBe(31.75);
    expect(p.total).toBe(140.15);
  });
});
