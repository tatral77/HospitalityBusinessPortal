import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { api, createApp, login, USERS } from './helpers';
import { Fixtures, loadFixtures } from './fixtures';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const day = (d: string | Date) => new Date(d).toISOString().slice(0, 10);

describe("Denny's calendar across years", () => {
  let app: INestApplication;
  let fx: Fixtures;

  beforeAll(async () => {
    app = await createApp();
    fx = await loadFixtures(app);
  });
  afterAll(async () => {
    await app.close();
  });

  it('adds the missing 12-31-2026 week and keeps budgets on their dates', async () => {
    const prisma = app.get(PrismaService);
    const owner = api(app, await login(app, USERS.owner));

    // 2027 as the old rule saved it: W01 on 01-07-2027, W52 on 12-30-2027.
    const oldStart = new Date('2027-01-07T13:00:00Z').getTime();
    await prisma.dennysWeek.createMany({
      data: Array.from({ length: 52 }, (_, i) => ({
        year: 2027,
        weekNo: i + 1,
        startsAt: new Date(oldStart + i * WEEK_MS),
        endsAt: new Date(oldStart + (i + 1) * WEEK_MS),
        periodNo: 1,
        month: 1,
        label: `old W${i + 1}`,
      })),
    });
    const oldW1 = await prisma.dennysWeek.findFirstOrThrow({ where: { year: 2027, weekNo: 1 } });
    const oldW52 = await prisma.dennysWeek.findFirstOrThrow({ where: { year: 2027, weekNo: 52 } });
    const storeId = fx.stores['8594'].id;
    await owner
      .put('/budgets', { rows: [{ storeId, weekId: oldW1.id, projectedSales: 36000, laborPct: 29, foodPct: 27.5 }] })
      .expect(200);

    // Two screens opening the year together must not collide.
    const [a, b] = await Promise.all([
      owner.get('/master/weeks?year=2027').expect(200),
      owner.get('/master/weeks?year=2027').expect(200),
    ]);
    expect(a.body.map((w: any) => w.id)).toEqual(b.body.map((w: any) => w.id));
    expect(a.body).toHaveLength(52);
    expect(day(a.body[0].startsAt)).toBe('2026-12-31');
    expect(a.body[0].startsAt).toBe(fx.week(52).endsAt);
    expect(a.body[1]).toMatchObject({ id: oldW1.id, weekNo: 2 });

    const budget = await owner.get(`/budgets/store/${storeId}/week/${oldW1.id}`).expect(200);
    expect(budget.body.budget.projectedSales).toBe(36000);

    const next = await owner.get('/master/weeks?year=2028').expect(200);
    expect(next.body).toHaveLength(52);
    expect(next.body[0]).toMatchObject({ id: oldW52.id, weekNo: 1 });
    expect(day(next.body[0].startsAt)).toBe('2027-12-30');
  });
});
