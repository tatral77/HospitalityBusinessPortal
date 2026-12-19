import { INestApplication } from '@nestjs/common';
import { api, createApp, login, USERS } from './helpers';
import { Fixtures, loadFixtures } from './fixtures';

const HEAD = 'Week (Start Date),2025 Base ($),2026 Conservative ($),2026 Base ($),2026 Optimistic ($),2026 Selected ($),Selected vs 2025 %,Quarter';

describe('Sales forecast upload', () => {
  let app: INestApplication;
  let fx: Fixtures;
  let owner: ReturnType<typeof api>;

  beforeAll(async () => {
    app = await createApp();
    fx = await loadFixtures(app);
    owner = api(app, await login(app, USERS.owner));
  });
  afterAll(async () => {
    await app.close();
  });

  /** A file for W30..W32 (W44 is the locked #7916 week) where Selected = `selected`. */
  const csv = (selected: number, weekNos = [30, 31, 32]) =>
    [
      HEAD,
      ...weekNos.map((n) => {
        const [y, m, d] = fx.week(n).startsAt.slice(0, 10).split('-');
        return `P1W${n}  (${m}/${d}/${y.slice(2)}),"$40,000.00","$38,000.00","$39,000.00","$41,000.00","$${selected.toLocaleString('en-US')}.00",-$0.03,Q3`;
      }),
    ].join('\r\n');
  const send = (who: ReturnType<typeof api>, url: string, text: string, name: string, fields: Record<string, string> = {}) => {
    const r = who.upload(url).attach('file', Buffer.from(text), name);
    for (const [k, v] of Object.entries(fields)) r.field(k, v);
    return r;
  };

  it('is for the Owner / Director only', async () => {
    const gm = api(app, await login(app, USERS.gm));
    await send(gm, '/budgets/forecasts/preview', csv(39000), '8594-2026.csv').expect(403);
    await send(gm, '/budgets/forecasts', csv(39000), '8594-2026.csv', { storeId: fx.stores['8594'].id }).expect(403);
    await gm.get('/budgets/forecasts').expect(403);
  });

  it('previews without saving: store from the file name, weeks by date, warnings', async () => {
    const store = fx.stores['8594'];
    const p = await send(owner, '/budgets/forecasts/preview', csv(39000, [30, 32]), '8594-2026.csv').expect(201);
    expect(p.body).toMatchObject({ store: { id: store.id }, storeFromFileName: true, forecastYear: 2026, errorCount: 0 });
    expect(p.body.rows.map((r: any) => r.weekId)).toEqual([fx.week(30).id, fx.week(32).id]);
    expect(p.body.rows[0]).toMatchObject({ selected: 39000, changePct: -2.5, budget: null, currentSelected: null });
    expect(p.body.totals.selected).toBe(78000);
    expect(p.body.warnings.join()).toMatch(/1 week\(s\) are missing/);
    expect((await owner.get('/budgets/forecasts').expect(200)).body).toHaveLength(0);

    const other = await send(owner, '/budgets/forecasts/preview', csv(39000), '8594-2026.csv', { storeId: fx.stores['8615'].id }).expect(201);
    expect(other.body.warnings.join()).toMatch(/says store #8594, but you chose #8615/);
    const unknown = await send(owner, '/budgets/forecasts/preview', csv(39000), 'forecast.csv').expect(201);
    expect(unknown.body.store).toBeNull();
  });

  it('refuses bad files and saves nothing from them', async () => {
    const storeId = fx.stores['8594'].id;
    await send(owner, '/budgets/forecasts/preview', 'x', '8594.xlsx').expect(400);
    await send(owner, '/budgets/forecasts', csv(39000), '8594-2026.csv').expect(400); // no store
    const friday = `${HEAD}\nP1W1 (07/31/26),1,1,1,1,1,,`;
    const p = await send(owner, '/budgets/forecasts/preview', friday, '8594-2026.csv').expect(201);
    expect(p.body.rows[0].error).toMatch(/No Denny's week starts on this date/);
    await send(owner, '/budgets/forecasts', friday, '8594-2026.csv', { storeId }).expect(400);
    expect((await owner.get('/budgets/forecasts').expect(200)).body).toHaveLength(0);
  });

  it('saves, feeds the budget grid, replaces only chosen budgets, and keeps history', async () => {
    const store = fx.stores['8594'];
    const [w30, w31, w32] = [30, 31, 32].map(fx.week);
    const grid = async () =>
      (await owner.get(`/budgets/grid?storeIds=${store.id}&fromWeekId=${w30.id}&toWeekId=${w32.id}`).expect(200)).body.rows;
    await owner
      .put('/budgets', {
        rows: [w30, w31].map((w) => ({ storeId: store.id, weekId: w.id, projectedSales: 20000, laborPct: 25, foodPct: 28, notes: 'keep me' })),
      })
      .expect(200);

    const first = await send(owner, '/budgets/forecasts', csv(39000), '8594-2026.csv', { storeId: store.id }).expect(201);
    expect(first.body).toMatchObject({ weeks: 3, budgetsReplaced: 0, fromWeekId: w30.id, toWeekId: w32.id });
    let rows = await grid();
    expect(rows[0]).toMatchObject({ projectedSales: 20000, forecast: { selected: 39000, optimistic: 41000 } });
    expect(rows[2]).toMatchObject({ projectedSales: null, forecast: { selected: 39000 } });

    // W32 has no budget, so it can't be "replaced"; the refusal saves nothing.
    await send(owner, '/budgets/forecasts', csv(40000), '8594-2026.csv', { storeId: store.id, replaceWeekIds: w32.id }).expect(400);
    expect((await owner.get('/budgets/forecasts').expect(200)).body).toHaveLength(1);

    const second = await send(owner, '/budgets/forecasts', csv(40000, [30, 31]), '8594-2026-v2.csv', {
      storeId: store.id,
      replaceWeekIds: w30.id,
      scenario: 'optimistic',
    }).expect(201);
    expect(second.body.budgetsReplaced).toBe(1);
    rows = await grid();
    expect(rows[0]).toMatchObject({ projectedSales: 41000, laborPct: 25, laborBudget: 10250, foodPct: 28, foodBudget: 11480, notes: 'keep me', forecast: { selected: 40000 } });
    expect(rows[1]).toMatchObject({ projectedSales: 20000, forecast: { selected: 40000 } });
    expect(rows[2]).toMatchObject({ forecast: { selected: 39000 } }); // not in the second file

    const uploads = (await owner.get('/budgets/forecasts').expect(200)).body;
    expect(uploads.map((u: any) => [u.fileName, u.weeks, u.activeWeeks])).toEqual([
      ['8594-2026-v2.csv', 2, 2],
      ['8594-2026.csv', 3, 1],
    ]);
  });

  it('will not replace the budget of a locked week', async () => {
    const storeId = fx.stores['7916'].id;
    const p = await send(owner, '/budgets/forecasts/preview', csv(39000, [44]), '7916-2026.csv').expect(201);
    expect(p.body.rows[0].locked).toBe(true);
    await send(owner, '/budgets/forecasts', csv(39000, [44]), '7916-2026.csv', { storeId, replaceWeekIds: fx.week(44).id }).expect(400);
  });

  it('two uploads at once leave one current forecast per week', async () => {
    const storeId = fx.stores['8615'].id;
    await Promise.all([36000, 37000].map((n) => send(owner, '/budgets/forecasts', csv(n), '8615-2026.csv', { storeId }).expect(201)));
    const uploads = (await owner.get('/budgets/forecasts').expect(200)).body.filter((u: any) => u.storeId === storeId);
    expect(uploads.map((u: any) => u.activeWeeks).sort()).toEqual([0, 3]);
  });

  it('reports forecast against actual sales', async () => {
    const store = fx.stores['7916'];
    const w = fx.week(44);
    await send(owner, '/budgets/forecasts', csv(30000, [44]), '7916-2026.csv', { storeId: store.id }).expect(201);
    const recap = await owner.get(`/recaps/store/${store.id}/week/${w.id}`).expect(200);
    const r = await owner.get(`/reports/forecast-vs-actual?fromWeekId=${w.id}&toWeekId=${w.id}&storeId=${store.id}`).expect(200);
    expect(r.body.rows).toHaveLength(1);
    expect(r.body.rows[0]).toMatchObject({ selected: 30000, actual: recap.body.netSale });
    expect(r.body.rows[0].variance).toBeCloseTo(recap.body.netSale - 30000, 2);
  });
});
