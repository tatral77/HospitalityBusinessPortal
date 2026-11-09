import { readFileSync } from 'fs';
import { join } from 'path';
import { ReceiptsService } from './receipts.service';

const FIXTURES = join(__dirname, '..', '..', 'test', 'fixtures');
const file = (name: string, mimetype: string) => {
  const buffer = readFileSync(join(FIXTURES, name));
  return { originalname: name, mimetype, size: buffer.length, buffer };
};

describe('ReceiptsService.scan (OCR and text PDFs)', () => {
  const prisma: any = { paidOutNature: { findFirst: async ({ where }: any) => ({ id: `nature-${where.code}` }) } };
  const attachments: any = { validateFile: () => undefined };
  const svc = new ReceiptsService(prisma, attachments);

  afterAll(() => svc.onModuleDestroy());

  it('reads a photographed grocery receipt with OCR', async () => {
    const r = await svc.scan(file('receipt_heb.png', 'image/png'));
    expect(r.source).toBe('OCR');
    expect(r.ocrConfidence).toBeGreaterThan(70);
    expect(r.merchant).toBe('H-E-B BRENHAM');
    expect(r.date).toBe('2026-11-05');
    expect(r.total).toBe(18.63);
    expect(r.items.length).toBe(4);
    expect(r.paymentMethod).toBe('Cash');
    expect(r.suggestedNatureId).toBe('nature-FOOD_PAID_OUT');
  });

  it('reads a computer-generated PDF bill', async () => {
    const r = await svc.scan(file('receipt_homedepot.pdf', 'application/pdf'));
    expect(r.source).toBe('PDF_TEXT');
    expect(r).toMatchObject({ merchant: 'THE HOME DEPOT #6564', date: '2026-11-06', total: 44.85, subtotal: 41.43, tax: 3.42, receiptNo: 'HD-77120345', paymentMethod: 'Card' });
    expect(r.items.map((i) => i.amount)).toEqual([12.48, 3.97, 24.98]);
    expect(r.suggestedNatureId).toBe('nature-MAINTENANCE');
  });

  it('explains what to do with HEIC photos', async () => {
    await expect(svc.scan({ originalname: 'x.heic', mimetype: 'image/heic', size: 3, buffer: Buffer.from('abc') })).rejects.toThrow(/HEIC/);
  });
});
