import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as XLSX from 'xlsx';
import { api, createApp, login, USERS } from './helpers';
import { Fixtures, loadFixtures } from './fixtures';

const binaryParser = (res: any, cb: any) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('Accounts payable lifecycle and reports', () => {
  let app: INestApplication;
  let fx: Fixtures;
  const WEEK = 48;

  beforeAll(async () => {
    app = await createApp();
    fx = await loadFixtures(app);
  });
  afterAll(async () => {
    await app.close();
  });

  it('uploads a CSV invoice, reviews, posts into the recap, pays and ages it', async () => {
    const gm = api(app, await login(app, USERS.gm));
    const acct = api(app, await login(app, USERS.accountant));
    const shift = api(app, await login(app, USERS.shift));
    const store = fx.stores['7916'];
    const week = fx.week(WEEK);
    const date = fx.dayIn(WEEK, 2);
    const items = await acct.get('/inventory/items').expect(200);
    const food = items.body.find((i: any) => i.vendorName === 'McLane' && i.category === 'FOOD');
    const csv =
      'Item #,Description,Qty Shipped,Unit Price,Ext Price\n' +
      `${food.vendorItemNo},${food.description},2,${(food.casePrice * 1.1).toFixed(2)},${(food.casePrice * 2.2).toFixed(2)}\n` +
      '999999,Unknown Mystery Item,1,10.00,10.00\n';

    const up = await gm
      .upload('/invoices/upload')
      .field('storeId', store.id)
      .field('vendorName', 'McLane')
      .field('invoiceNo', 'E2E-1001')
      .field('date', date)
      .attach('file', Buffer.from(csv), { filename: 'mclane.csv', contentType: 'text/csv' })
      .expect(201);
    expect(up.body).toMatchObject({ status: 'UPLOADED', source: 'CSV_UPLOAD', invoiceNo: 'E2E-1001' });
    expect(up.body.lines).toHaveLength(2);
    expect(up.body.parseWarnings.join(' ')).toMatch(/did not match/);
    expect(up.body.attachments).toHaveLength(1);
    expect(up.body.priceVariance.flaggedCount).toBe(1);
    const total = up.body.total;

    // Duplicate upload is refused.
    await gm
      .upload('/invoices/upload')
      .field('storeId', store.id)
      .field('vendorName', 'McLane')
      .field('invoiceNo', 'E2E-1001')
      .field('date', date)
      .attach('file', Buffer.from(csv), { filename: 'mclane.csv', contentType: 'text/csv' })
      .expect(400);

    // Not counted in the recap until posted.
    const recapBefore = await acct.get(`/recaps/store/${store.id}/week/${week.id}`).expect(200);
    expect(recapBefore.body.mclaneTotal).toBe(0);

    // Accountant gets a notification and sees it in the approvals queue.
    const queue = await acct.get('/approvals/queue').expect(200);
    expect(queue.body.items.some((i: any) => i.kind === 'VENDOR_INVOICE' && i.id === up.body.id)).toBe(true);

    await shift.post(`/invoices/${up.body.id}/post`).expect(403);
    await gm.post(`/invoices/${up.body.id}/review`).expect(201);
    await gm.post(`/invoices/${up.body.id}/review`).expect(400);
    await gm.patch(`/invoices/${up.body.id}`, { termsDays: 0 }).expect(200);
    const posted = await acct.post(`/invoices/${up.body.id}/post`).expect(201);
    expect(posted.body.status).toBe('POSTED');
    await acct.patch(`/invoices/${up.body.id}`, { total: 1 }).expect(400);

    const recapAfter = await acct.get(`/recaps/store/${store.id}/week/${week.id}`).expect(200);
    expect(recapAfter.body.mclaneTotal).toBeCloseTo(total, 2);

    const aging = await acct.get(`/invoices/ap-aging?asOf=2027-01-15`).expect(200);
    const mclane = aging.body.vendors.find((v: any) => v.vendorName === 'McLane');
    expect(mclane.total).toBeGreaterThanOrEqual(total);
    expect(aging.body.invoices.find((i: any) => i.id === up.body.id).bucket).toBe('d31_60');

    await acct.post(`/invoices/${up.body.id}/pay`, {}).expect(400);
    const paid = await acct.post(`/invoices/${up.body.id}/pay`, { paymentMethod: 'ACH', paymentRef: 'ACH-778' }).expect(201);
    expect(paid.body.status).toBe('PAID');
    const aging2 = await acct.get(`/invoices/ap-aging?asOf=2027-01-15`).expect(200);
    expect(aging2.body.invoices.some((i: any) => i.id === up.body.id)).toBe(false);

    // Voiding a paid invoice takes it back out of the recap.
    const voided = await acct.post(`/invoices/${up.body.id}/void`, { reason: 'Billed to wrong store' }).expect(201);
    expect(voided.body.status).toBe('VOID');
    const recapVoid = await acct.get(`/recaps/store/${store.id}/week/${week.id}`).expect(200);
    expect(recapVoid.body.mclaneTotal).toBe(0);
  });

  describe('real McLane and produce PDFs', () => {
    const fixture = (f: string) => readFileSync(join(__dirname, 'fixtures', f));

    it('reads a McLane invoice to the cent and splits food / non-food from the GL summary', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const res = await gm
        .upload('/invoices/upload')
        .field('storeId', fx.stores['7916'].id)
        .attach('file', fixture('05_Aug_2026.pdf'), { filename: '05_Aug_2026.pdf', contentType: 'application/pdf' })
        .expect(201);
      expect(res.body).toMatchObject({ invoiceNo: '82523944', type: 'INVOICE', status: 'UPLOADED', vendorName: 'McLane' });
      expect(res.body.total).toBeCloseTo(6927.73, 2);
      expect(res.body.foodAmount).toBeCloseTo(5963.64, 2);
      expect(res.body.nonFoodAmount).toBeCloseTo(942.02, 2);
      expect(res.body.miscAmount).toBeCloseTo(22.07, 2);
      expect(res.body.date.slice(0, 10)).toBe('2026-08-05');
      expect(res.body.glSummary.rows.length).toBeGreaterThan(0);
      expect(res.body.parseWarnings.join(' ')).toMatch(/GL code 9999 has no label/);
      expect(res.body.lines.length).toBeGreaterThan(0);
    });

    it('reads a McLane credit memo and warns about the store number when uploaded to the wrong store', async () => {
      const owner = api(app, await login(app, USERS.owner));
      const res = await owner
        .upload('/invoices/upload')
        .field('storeId', fx.stores['8615'].id)
        .attach('file', fixture('10_Sept_2026.pdf'), { filename: '10_Sept_2026.pdf', contentType: 'application/pdf' })
        .expect(201);
      expect(res.body).toMatchObject({ invoiceNo: '82842405', type: 'CREDIT', originalInvoiceNo: '82822063' });
      expect(res.body.total).toBeCloseTo(20.22, 2);
      expect(res.body.parseWarnings.join(' ')).toMatch(/addressed to store #7916/);
    });

    it('needs the vendor chosen for a produce invoice, then reads it', async () => {
      const gm = api(app, await login(app, 'gm.collegestation@lonestarhospitality.com'));
      const store = fx.stores['7631'];
      await gm
        .upload('/invoices/upload')
        .field('storeId', store.id)
        .attach('file', fixture('produce_order_invoice.pdf'), { filename: 'produce.pdf', contentType: 'application/pdf' })
        .expect(400);
      const res = await gm
        .upload('/invoices/upload')
        .field('storeId', store.id)
        .field('vendorName', 'Brothers Produce')
        .attach('file', fixture('produce_order_invoice.pdf'), { filename: 'produce.pdf', contentType: 'application/pdf' })
        .expect(201);
      expect(res.body).toMatchObject({ invoiceNo: '5825497', vendorName: 'Brothers Produce', type: 'INVOICE' });
      expect(res.body.total).toBeCloseTo(336.02, 2);
      expect(res.body.foodAmount).toBeCloseTo(336.02, 2);
      expect(res.body.lines).toHaveLength(14);
      expect(res.body.parseWarnings.join(' ')).not.toMatch(/not the selected store/);
    });
  });

  it('keeps invoices in their week on the recap, and moves or removes them', async () => {
    const acct = api(app, await login(app, USERS.accountant));
    const gm = api(app, await login(app, USERS.gm));
    const store = fx.stores['8615'];
    const weekA = fx.week(50);
    const weekB = fx.week(51);
    const csv = 'Item #,Description,Qty Shipped,Unit Price,Ext Price\n123,Test Food,1,500.00,500.00\n';
    const up = await gm
      .upload('/invoices/upload')
      .field('storeId', store.id)
      .field('vendorName', 'McLane')
      .field('invoiceNo', 'WEEK-TEST-1')
      .field('date', fx.dayIn(50, 1))
      .attach('file', Buffer.from(csv), { filename: 'w.csv', contentType: 'text/csv' })
      .expect(201);
    expect(up.body.weekId).toBe(weekA.id);
    await acct.post(`/invoices/${up.body.id}/post`).expect(201);

    const inA = await acct.get(`/invoices/week/${store.id}/${weekA.id}`).expect(200);
    expect(inA.body.invoices.map((i: any) => i.id)).toContain(up.body.id);
    expect(inA.body.totals.mclaneTotal).toBeCloseTo(500, 2);
    let recapA = await acct.get(`/recaps/store/${store.id}/week/${weekA.id}`).expect(200);
    expect(recapA.body.mclaneTotal).toBeCloseTo(500, 2);

    // Moving a posted invoice needs a reason; it then leaves week A's recap and joins week B's.
    await acct.post(`/invoices/${up.body.id}/week`, { weekId: weekB.id }).expect(400);
    await acct.post(`/invoices/${up.body.id}/week`, { weekId: weekB.id, reason: 'Delivered next week' }).expect(201);
    recapA = await acct.get(`/recaps/store/${store.id}/week/${weekA.id}`).expect(200);
    expect(recapA.body.mclaneTotal).toBe(0);
    const recapB = await acct.get(`/recaps/store/${store.id}/week/${weekB.id}`).expect(200);
    expect(recapB.body.mclaneTotal).toBeCloseTo(500, 2);

    // Removing it from the week takes it out of every recap; it stays in AP.
    const removed = await acct.post(`/invoices/${up.body.id}/week`, { weekId: null, reason: 'Billing dispute' }).expect(201);
    expect(removed.body.weekId).toBeNull();
    const recapB2 = await acct.get(`/recaps/store/${store.id}/week/${weekB.id}`).expect(200);
    expect(recapB2.body.mclaneTotal).toBe(0);
    const inB = await acct.get(`/invoices/week/${store.id}/${weekB.id}`).expect(200);
    expect(inB.body.invoices).toHaveLength(0);

    // A shift manager cannot move invoices.
    const shift = api(app, await login(app, USERS.shift));
    await shift.post(`/invoices/${up.body.id}/week`, { weekId: weekA.id }).expect(403);
  });

  it('stores McLane lines item by item and reports item quantities and prices by month', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const acct = api(app, await login(app, USERS.accountant));
    const store = fx.stores['7916'];
    const up = await owner
      .upload('/invoices/upload')
      .field('storeId', store.id)
      .attach('file', readFileSync(join(__dirname, 'fixtures', '9_sept_2026.pdf')), { filename: '9_sept_2026.pdf', contentType: 'application/pdf' })
      .expect(201);
    // Food, non-food and misc are kept separately and add up to the invoice total.
    expect(up.body.foodAmount).toBeCloseTo(6879.75, 2);
    expect(up.body.nonFoodAmount).toBeCloseTo(1069.3, 2);
    expect(up.body.miscAmount).toBeCloseTo(-26.56, 2);
    expect(up.body.foodAmount + up.body.nonFoodAmount + up.body.miscAmount).toBeCloseTo(up.body.total, 2);
    const lines = up.body.lines;
    expect(lines.length).toBeGreaterThan(80);
    const apple = lines.find((l: any) => l.vendorItemNo === '211990');
    expect(apple).toMatchObject({ description: 'APPLE CRISP', qtyShipped: 1, unitOfMeasure: 'CA', unitPrice: 57.16, extended: 57.16, glCode: '5012', category: 'FOOD' });
    expect(lines.some((l: any) => l.category === 'NON_FOOD')).toBe(true);
    expect(lines.every((l: any) => l.lineNo)).toBe(true);

    await acct.post(`/invoices/${up.body.id}/post`).expect(201);
    const rep = await acct
      .get(`/reports/item-purchases?from=2026-09-01&to=2026-09-30&storeId=${store.id}&groupBy=month`)
      .expect(200);
    const row = rep.body.rows.find((r: any) => r.itemNo === '211990');
    expect(row).toMatchObject({ period: '2026-09', description: 'APPLE CRISP', vendor: 'McLane', category: 'Food', qty: 1, amount: 57.16, avgPrice: 57.16 });
    expect(rep.body.columns.map((c: any) => c.key)).toEqual(expect.arrayContaining(['period', 'qty', 'amount', 'avgPrice', 'lastPrice']));
    const nonFood = await acct
      .get(`/reports/item-purchases?from=2026-09-01&to=2026-09-30&storeId=${store.id}&category=NON_FOOD`)
      .expect(200);
    expect(nonFood.body.rows.length).toBeGreaterThan(0);
    expect(nonFood.body.rows.every((r: any) => r.category === 'Non-food')).toBe(true);
  });

  it('scans a receipt photo and a PDF bill for a paid out', async () => {
    const shift = api(app, await login(app, USERS.shift));
    const photo = await shift
      .upload('/receipts/scan')
      .attach('file', readFileSync(join(__dirname, 'fixtures', 'receipt_heb.png')), { filename: 'receipt.png', contentType: 'image/png' })
      .expect(201);
    expect(photo.body).toMatchObject({ source: 'OCR', merchant: 'H-E-B BRENHAM', date: '2026-11-05', total: 18.63 });
    expect(photo.body.suggestedNatureId).toBe(fx.natures.paidOut.FOOD_PAID_OUT.id);
    const pdf = await shift
      .upload('/receipts/scan')
      .attach('file', readFileSync(join(__dirname, 'fixtures', 'receipt_homedepot.pdf')), { filename: 'bill.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(pdf.body).toMatchObject({ source: 'PDF_TEXT', total: 44.85, tax: 3.42 });
    expect(pdf.body.suggestedNatureId).toBe(fx.natures.paidOut.MAINTENANCE.id);
    await shift
      .upload('/receipts/scan')
      .attach('file', Buffer.from('hello'), { filename: 'note.txt', contentType: 'text/plain' })
      .expect(400);
  });

  it('subtracts credit memos from their week and keeps other vendors out of the recap', async () => {
    const acct = api(app, await login(app, USERS.accountant));
    const store = fx.stores['9318'];
    const week = fx.week(52);
    const day = fx.dayIn(52, 1);
    const upload = (vendorName: string, invoiceNo: string, amount: number) =>
      acct
        .upload('/invoices/upload')
        .field('storeId', store.id)
        .field('vendorName', vendorName)
        .field('invoiceNo', invoiceNo)
        .field('date', day)
        .attach('file', Buffer.from(`Item #,Description,Qty Shipped,Unit Price,Ext Price\n999001,Line,1,${amount.toFixed(2)},${amount.toFixed(2)}\n`), {
          filename: 'i.csv',
          contentType: 'text/csv',
        })
        .expect(201);

    const mcl = await upload('McLane', 'CR-TEST-INV', 600);
    await acct.post(`/invoices/${mcl.body.id}/post`).expect(201);
    const produce = await upload('Brothers Produce', 'CR-TEST-PRO', 250);
    await acct.post(`/invoices/${produce.body.id}/post`).expect(201);
    const ecolab = await upload('Ecolab', 'CR-TEST-ECO', 180);
    expect(ecolab.body.foodAmount).toBe(0);
    expect(ecolab.body.parseWarnings.join(' ')).toMatch(/does not change the weekly recap/);
    await acct.post(`/invoices/${ecolab.body.id}/post`).expect(201);

    let recap = await acct.get(`/recaps/store/${store.id}/week/${week.id}`).expect(200);
    expect(recap.body.mclaneTotal).toBeCloseTo(600, 2);
    expect(recap.body.produce).toBeCloseTo(250, 2); // Ecolab did not land in Produce

    // A McLane credit memo entered manually (posted immediately) reduces the same week.
    await acct
      .post('/inventory/invoices', {
        storeId: store.id,
        vendorName: 'McLane Foodservice',
        invoiceNo: 'CR-TEST-CM',
        date: day,
        type: 'CREDIT',
        reasonCode: 'Damaged',
        total: 100,
        foodAmount: 100,
      })
      .expect(201);
    recap = await acct.get(`/recaps/store/${store.id}/week/${week.id}`).expect(200);
    expect(recap.body.mclaneTotal).toBeCloseTo(500, 2);
    expect(recap.body.mclaneFood).toBeCloseTo(500, 2);

    const list = await acct.get(`/invoices/week/${store.id}/${week.id}`).expect(200);
    expect(list.body.totals).toMatchObject({ mclaneTotal: 500, mclaneFood: 500, produce: 250, credits: 100, notInRecap: 1 });
    const eco = list.body.invoices.find((i: any) => i.invoiceNo === 'CR-TEST-ECO');
    expect(eco.recapBucket).toBeNull();
    expect(eco.recapEffect).toBeNull();
    const cm = list.body.invoices.find((i: any) => i.invoiceNo === 'CR-TEST-CM');
    expect(cm.recapEffect).toEqual({ total: -100, food: -100 });
  });

  it('rejects files that are not invoices', async () => {
    const gm = api(app, await login(app, USERS.gm));
    await gm
      .upload('/invoices/upload')
      .field('storeId', fx.stores['7916'].id)
      .attach('file', Buffer.from('hello'), { filename: 'note.txt', contentType: 'text/plain' })
      .expect(400);
  });

  describe('reports', () => {
    it('lists the report catalog', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const res = await gm.get('/reports').expect(200);
      expect(res.body.map((r: any) => r.key)).toEqual(
        expect.arrayContaining(['weekly-recap', 'annual-summary', 'paid-outs', 'food-cost', 'ap-aging', 'scheduled-labor']),
      );
    });

    it('returns JSON rows limited to the user\'s stores', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const owner = api(app, await login(app, USERS.owner));
      const week = fx.week(45);
      const mine = await gm.get(`/reports/weekly-recap?weekId=${week.id}`).expect(200);
      const all = await owner.get(`/reports/weekly-recap?weekId=${week.id}`).expect(200);
      expect(mine.body.rows.length).toBeLessThan(all.body.rows.length);
      expect(all.body.columns[0]).toMatchObject({ key: 'store' });
      await gm.get('/reports/weekly-recap').expect(400);
      await gm.get('/reports/nope').expect(404);
    });

    it('exports XLSX and CSV, and requires the export permission', async () => {
      const owner = api(app, await login(app, USERS.owner));
      const shift = api(app, await login(app, USERS.shift));
      const week = fx.week(45);
      const xlsx = await owner
        .get(`/reports/weekly-recap?weekId=${week.id}&format=xlsx`)
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      expect(xlsx.headers['content-type']).toContain('spreadsheetml');
      const wb = XLSX.read(xlsx.body, { type: 'buffer' });
      const rows: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
      expect(rows.some((r) => r[0] === 'Store')).toBe(true);

      const csv = await owner.get(`/reports/paid-outs?from=2026-01-01&to=2026-12-31&format=csv`).expect(200);
      expect(csv.headers['content-type']).toContain('text/csv');
      expect(csv.text).toContain('Date,Store,Nature');

      await shift.get(`/reports/weekly-recap?weekId=${week.id}&format=xlsx`).expect(403);
      await shift.get(`/reports/weekly-recap?weekId=${week.id}`).expect(200);
    });

    it('runs food cost, annual summary, AP aging and scheduled labor', async () => {
      const owner = api(app, await login(app, USERS.owner));
      await owner.get('/reports/food-cost?year=2026&month=10').expect(200);
      await owner.get(`/reports/annual-summary?storeId=${fx.stores['7916'].id}&year=2026`).expect(200);
      await owner.get('/reports/ap-aging').expect(200);
      await owner.get(`/reports/scheduled-labor?weekId=${fx.week(45).id}`).expect(200);
      await owner.get('/reports/food-cost?year=2026&month=13').expect(400);
    });
  });
});
