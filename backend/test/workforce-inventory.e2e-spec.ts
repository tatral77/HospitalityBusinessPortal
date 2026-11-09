import { INestApplication } from '@nestjs/common';
import { api, createApp, login, USERS } from './helpers';
import { Fixtures, loadFixtures } from './fixtures';

describe('Employees, scheduling and inventory controls', () => {
  let app: INestApplication;
  let fx: Fixtures;
  const WEEK = 49;

  beforeAll(async () => {
    app = await createApp();
    fx = await loadFixtures(app);
  });
  afterAll(async () => {
    await app.close();
  });

  describe('employees', () => {
    it('hires an employee with onboarding, status history and rate history', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const store = fx.stores['7916'];
      await gm.post('/workforce/employees', { name: 'No Jobs', storeId: store.id }).expect(400);
      await gm.post('/workforce/employees', { name: 'Bad Job', storeId: store.id, jobs: [{ jobCode: 'XX' }] }).expect(400);

      const created = await gm
        .post('/workforce/employees', {
          name: 'Jordan E2E',
          storeId: store.id,
          email: 'jordan.e2e@example.com',
          hireDate: '2026-11-01',
          jobs: [{ jobCode: '5' }, { jobCode: '12', payRate: 11.5 }],
        })
        .expect(201);
      const emp = created.body;
      expect(emp.status).toBe('ONBOARDING');
      expect(emp.jobs.map((j: any) => j.jobCode).sort()).toEqual(['12', '5']);
      expect(emp.statusHistory).toHaveLength(1);
      expect(emp.rateHistory).toHaveLength(2);
      expect(emp.onboardingTasks.length).toBeGreaterThan(0);

      // Activation is blocked until required onboarding items are done.
      await gm.post(`/workforce/employees/${emp.id}/status`, { status: 'ACTIVE' }).expect(400);

      // Rate change rules: tipped minimum, no-op change.
      await gm.put(`/workforce/employees/${emp.id}/jobs`, { jobCode: '12', payRate: 5 }).expect(400);
      await gm.put(`/workforce/employees/${emp.id}/jobs`, { jobCode: '12', payRate: 11.5 }).expect(400);
      const raised = await gm
        .put(`/workforce/employees/${emp.id}/jobs`, { jobCode: '12', payRate: 12.25, reason: '90-day review' })
        .expect(200);
      const latest = raised.body.rateHistory[0];
      expect(latest).toMatchObject({ jobCode: '12', oldRate: 11.5, newRate: 12.25, reason: '90-day review' });

      await gm.post(`/workforce/employees/${emp.id}/status`, { status: 'TERMINATED' }).expect(400);
      const term = await gm
        .post(`/workforce/employees/${emp.id}/status`, { status: 'TERMINATED', reason: 'Did not start', effectiveOn: '2026-11-08' })
        .expect(201);
      expect(term.body.status).toBe('TERMINATED');
      expect(term.body.statusHistory[0]).toMatchObject({ fromStatus: 'ONBOARDING', toStatus: 'TERMINATED' });
    });

    it('stops a shift manager from changing pay rates', async () => {
      const shift = api(app, await login(app, USERS.shift));
      const list = await shift.get(`/workforce/employees?storeId=${fx.stores['7916'].id}`).expect(200);
      await shift.put(`/workforce/employees/${list.body[0].id}/jobs`, { jobCode: '5', payRate: 3 }).expect(403);
    });
  });

  describe('scheduling', () => {
    it('builds, publishes, locks and unpublishes a weekly schedule', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const shift = api(app, await login(app, USERS.shift));
      const store = fx.stores['7916'];
      const week = fx.week(WEEK);
      const sched = await gm.get(`/workforce/schedule/${store.id}/${week.id}`).expect(200);
      expect(sched.body.days).toHaveLength(7);
      const ready = sched.body.employees.find((e: any) => !e.blockedReason && e.status === 'ACTIVE');
      expect(ready).toBeTruthy();

      await gm.post(`/workforce/schedule/${store.id}/${week.id}/publish`).expect(400); // nothing to publish

      const day = sched.body.days[1];
      const added = await shift
        .post(`/workforce/schedule/${store.id}/${week.id}/shifts`, {
          employeeId: ready.id,
          date: day,
          startTime: '06:00',
          endTime: '14:30',
          station: 'FOH_SERVER',
        })
        .expect(201);
      const s = added.body.shifts.find((x: any) => x.employeeId === ready.id);
      expect(s.scheduledHours).toBe(8.5);
      expect(added.body.totals.hours).toBeGreaterThanOrEqual(8.5);

      // Same person twice on one day is refused; outside-week dates too.
      await shift
        .post(`/workforce/schedule/${store.id}/${week.id}/shifts`, { employeeId: ready.id, date: day, startTime: '15:00', endTime: '20:00' })
        .expect(400);
      await shift
        .post(`/workforce/schedule/${store.id}/${week.id}/shifts`, { employeeId: ready.id, date: '2026-01-01' })
        .expect(400);

      const edited = await shift.patch(`/workforce/shifts/${s.id}`, { endTime: '12:00' }).expect(200);
      expect(edited.body.shifts.find((x: any) => x.id === s.id).scheduledHours).toBe(6);

      await shift.post(`/workforce/schedule/${store.id}/${week.id}/publish`).expect(403);
      const pub = await gm.post(`/workforce/schedule/${store.id}/${week.id}/publish`).expect(201);
      expect(pub.body.schedule.status).toBe('PUBLISHED');
      await shift.patch(`/workforce/shifts/${s.id}`, { endTime: '13:00' }).expect(400);
      await shift.delete(`/workforce/shifts/${s.id}`).expect(400);

      await gm.post(`/workforce/schedule/${store.id}/${week.id}/unpublish`, {}).expect(400);
      await gm.post(`/workforce/schedule/${store.id}/${week.id}/unpublish`, { reason: 'Swap' }).expect(201);
      await shift.delete(`/workforce/shifts/${s.id}`).expect(200);
    });

    it('imports shifts from CSV and reports bad rows', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const store = fx.stores['7916'];
      const week = fx.week(WEEK);
      const sched = await gm.get(`/workforce/schedule/${store.id}/${week.id}`).expect(200);
      const ready = sched.body.employees.find((e: any) => !e.blockedReason && e.status === 'ACTIVE');
      const csv = `employee,date,start,end,station\n${ready.name},${sched.body.days[3]},07:00,15:00,FOH_SERVER\nNobody Here,${sched.body.days[3]},07:00,15:00,FOH_SERVER\n`;
      const res = await gm.post(`/workforce/schedule/${store.id}/${week.id}/import`, { csv }).expect(201);
      expect(res.body.added).toBe(1);
      expect(res.body.failed).toBe(1);
      expect(res.body.results[1].message).toMatch(/not found/);
    });
  });

  describe('inventory', () => {
    it('keeps the seeded closed October figures when the month is viewed', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const oct = await gm.get(`/inventory/store/${fx.stores['7916'].id}/count?year=2026&month=10`).expect(200);
      expect(oct.body.status).toBe('LOCKED');
      expect(oct.body.closingValue).toBe(20000);
      expect(oct.body.foodCostPct).toBe(27.48);
      const nov = await gm.get(`/inventory/store/${fx.stores['7916'].id}/count?year=2026&month=11`).expect(200);
      expect(nov.body.openingValue).toBe(20000);
      expect(nov.body.foodCostPct).toBe(28.18);
    });

    it('batch-saves sub-location lines, applies overrides, closes and reopens the month', async () => {
      const gm = api(app, await login(app, USERS.gm));
      const dir = api(app, await login(app, USERS.dirops));
      const store = fx.stores['8615'];
      const count = await gm.get(`/inventory/store/${store.id}/count?year=2026&month=12`).expect(200);
      const items = await gm.get('/inventory/items').expect(200);
      const [a, b] = items.body.filter((i: any) => i.vendorName === 'McLane' && i.casePrice > 0);

      const saved = await gm
        .put(`/inventory/count/${count.body.id}/lines/batch`, {
          lines: [
            { itemId: a.id, location: 'Freezer', subLocation: 'Walk-in Shelf 1', boxes: 2, packets: 0 },
            { itemId: a.id, location: 'Freezer', subLocation: 'Reach-in', boxes: 1, packets: 0 },
            { itemId: b.id, location: 'Dry Storage', boxes: 3, packets: 0 },
          ],
        })
        .expect(200);
      expect(saved.body.lines.filter((l: any) => l.itemId === a.id)).toHaveLength(2);
      expect(Object.keys(saved.body.bySubLocation)).toEqual(expect.arrayContaining(['Freezer › Walk-in Shelf 1', 'Freezer › Reach-in']));

      await gm.post(`/inventory/count/${count.body.id}/overrides`, { openingOverride: 1000, openingOverrideReason: 'x' }).expect(403);
      await dir.post(`/inventory/count/${count.body.id}/overrides`, { openingOverride: 1000 }).expect(400);
      const ov = await dir
        .post(`/inventory/count/${count.body.id}/overrides`, {
          openingOverride: 12000,
          openingOverrideReason: 'Prior month count corrected',
          netSalesOverride: 60000,
          netSalesOverrideReason: 'DSR restated',
        })
        .expect(201);
      expect(ov.body.effectiveOpening).toBe(12000);
      expect(ov.body.effectiveSales).toBe(60000);
      const expectedPct = Math.round(((12000 + ov.body.netFoodPurchases - ov.body.closingValue) / 60000) * 10000) / 100;
      expect(ov.body.foodCostPct).toBeCloseTo(expectedPct, 1);

      await dir.post(`/inventory/count/${count.body.id}/close`).expect(400); // must be submitted first
      await gm
        .patch(`/inventory/count/${count.body.id}/header`, {
          countedByFreezer: 'A',
          countedByCooler: 'B',
          countedByDry: 'C',
          countedByProduce: 'D',
          status: 'SUBMITTED',
        })
        .expect(200);
      await gm.post(`/inventory/count/${count.body.id}/close`).expect(403);
      const closed = await dir.post(`/inventory/count/${count.body.id}/close`).expect(201);
      expect(closed.body.status).toBe('LOCKED');

      // Viewing a closed month must never recompute or overwrite its stored figures.
      const viewed = await gm.get(`/inventory/store/${store.id}/count?year=2026&month=12`).expect(200);
      expect(viewed.body.foodCostPct).toBe(closed.body.foodCostPct);
      expect(viewed.body.closingValue).toBe(closed.body.closingValue);
      await gm
        .put(`/inventory/count/${count.body.id}/lines/batch`, { lines: [{ itemId: b.id, location: 'Dry Storage', boxes: 4, packets: 0 }] })
        .expect(400);
      await dir.post(`/inventory/count/${count.body.id}/reopen`, { reason: '' }).expect(400);
      const reopened = await dir.post(`/inventory/count/${count.body.id}/reopen`, { reason: 'Late delivery found' }).expect(201);
      expect(reopened.body.status).toBe('DRAFT');
    });
  });
});
