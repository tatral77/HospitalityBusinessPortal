import { INestApplication } from '@nestjs/common';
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
