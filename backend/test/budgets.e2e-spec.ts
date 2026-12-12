import { INestApplication } from '@nestjs/common';
import { api, createApp, login, USERS } from './helpers';
import { Fixtures, loadFixtures } from './fixtures';

describe('Labor & food cost budgets', () => {
  let app: INestApplication;
  let fx: Fixtures;

  beforeAll(async () => {
    app = await createApp();
    fx = await loadFixtures(app);
  });
  afterAll(async () => {
    await app.close();
  });

  it('lets only the Owner / Director set budgets, for several stores and a week range', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const gm = api(app, await login(app, USERS.gm));
    const s1 = fx.stores['7916'];
    const s2 = fx.stores['8615'];
    const from = fx.week(40);
    const to = fx.week(42);

    await gm.get(`/budgets/grid?storeIds=${s1.id}&fromWeekId=${from.id}&toWeekId=${to.id}`).expect(403);
    await gm.put('/budgets', { rows: [] }).expect(403);

    const grid = await owner.get(`/budgets/grid?storeIds=${s1.id},${s2.id}&fromWeekId=${from.id}&toWeekId=${to.id}`).expect(200);
    expect(grid.body.weeks).toHaveLength(3);
    expect(grid.body.rows).toHaveLength(6); // 2 stores x 3 weeks
    expect(grid.body.rows[0]).toMatchObject({ saved: false, laborPct: s1.targetLaborPct, foodPct: s1.targetFoodPct });

    await owner.put('/budgets', { rows: [{ storeId: s1.id, weekId: from.id, projectedSales: 0, laborPct: 25, foodPct: 28 }] }).expect(400);
    await owner.put('/budgets', { rows: [{ storeId: s1.id, weekId: from.id, projectedSales: 30000, laborPct: 120, foodPct: 28 }] }).expect(400);

    const rows = grid.body.rows.map((r: any) => ({ storeId: r.storeId, weekId: r.weekId, projectedSales: 30000, laborPct: 25, foodPct: 28 }));
    const saved = await owner.put('/budgets', { rows }).expect(200);
    expect(saved.body.saved).toBe(6);

    const again = await owner.get(`/budgets/grid?storeIds=${s1.id}&fromWeekId=${from.id}&toWeekId=${to.id}`).expect(200);
    expect(again.body.rows[0]).toMatchObject({ saved: true, projectedSales: 30000, laborBudget: 7500, foodBudget: 8400 });

    // GMs see their store's budget read-only and were told about it.
    const view = await gm.get(`/budgets/store/${s1.id}/week/${from.id}`).expect(200);
    expect(view.body).toMatchObject({ hasBudget: true, budget: { projectedSales: 30000, laborBudget: 7500, foodBudget: 8400 } });
    const notes = await gm.get('/notifications').expect(200);
    expect(notes.body.some((n: any) => n.type === 'BUDGET_SET')).toBe(true);
  });

  it('refuses budgets for a locked week', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const s = fx.stores['7916'];
    const locked = fx.week(44); // seeded as LOCKED for #7916
    await owner.put('/budgets', { rows: [{ storeId: s.id, weekId: locked.id, projectedSales: 30000, laborPct: 25, foodPct: 28 }] }).expect(400);
  });

  it('shows the budget on the schedule and blocks publishing over budget until approved', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const dir = api(app, await login(app, USERS.dirops));
    const gm = api(app, await login(app, USERS.gm));
    const store = fx.stores['7916'];
    const week = fx.week(41);

    // A tiny budget: $20 projected sales x 25% = $5 of labor, so any real shift goes over it.
    await owner.put('/budgets', { rows: [{ storeId: store.id, weekId: week.id, projectedSales: 20, laborPct: 25, foodPct: 30 }] }).expect(200);
    let sched = await gm.get(`/workforce/schedule/${store.id}/${week.id}`).expect(200);
    expect(sched.body.budget).toMatchObject({ hasBudget: true, needsApproval: false, budget: { laborBudget: 5, foodBudget: 6 } });

    const emp = sched.body.employees.find((e: any) => !e.blockedReason && e.status === 'ACTIVE');
    await gm
      .post(`/workforce/schedule/${store.id}/${week.id}/shifts`, { employeeId: emp.id, date: sched.body.days[1], startTime: '06:00', endTime: '14:00', station: 'FOH_SERVER' })
      .expect(201);
    sched = await gm.get(`/workforce/schedule/${store.id}/${week.id}`).expect(200);
    expect(sched.body.budget.needsApproval).toBe(true);
    expect(sched.body.budget.overBy).toBeGreaterThan(0);

    // Publishing is refused; a request needs a reason.
    const blocked = await gm.post(`/workforce/schedule/${store.id}/${week.id}/publish`).expect(400);
    expect(blocked.body.message).toMatch(/over the budgeted/);
    await gm.post(`/budgets/store/${store.id}/week/${week.id}/request-approval`, { reason: '' }).expect(400);
    const req = await gm.post(`/budgets/store/${store.id}/week/${week.id}/request-approval`, { reason: 'Catering order Saturday' }).expect(201);
    expect(req.body.pendingApproval).toMatchObject({ status: 'PENDING', reason: 'Catering order Saturday' });

    // The Owner / Director sees it in the Approvals queue and was notified.
    const queue = await dir.get('/approvals/queue').expect(200);
    const item = queue.body.items.find((i: any) => i.kind === 'LABOR_BUDGET' && i.storeId === store.id);
    expect(item).toBeTruthy();
    const dirNotes = await dir.get('/notifications').expect(200);
    expect(dirNotes.body.some((n: any) => n.type === 'LABOR_OVER_BUDGET')).toBe(true);

    // The GM cannot approve it; rejecting needs a comment.
    await gm.post(`/budgets/approvals/${item.id}/decide`, { decision: 'APPROVED' }).expect(403);
    await dir.post(`/budgets/approvals/${item.id}/decide`, { decision: 'REJECTED' }).expect(400);
    await dir.post(`/budgets/approvals/${item.id}/decide`, { decision: 'APPROVED', comment: 'OK for catering' }).expect(201);

    sched = await gm.get(`/workforce/schedule/${store.id}/${week.id}`).expect(200);
    expect(sched.body.budget.needsApproval).toBe(false);
    expect(sched.body.budget.approvedLimit).toBeGreaterThan(5);
    const gmNotes = await gm.get('/notifications').expect(200);
    expect(gmNotes.body.some((n: any) => n.type === 'LABOR_OVER_BUDGET_DECIDED')).toBe(true);

    // Growing past the approved amount needs a new approval.
    await gm
      .post(`/workforce/schedule/${store.id}/${week.id}/shifts`, { employeeId: emp.id, date: sched.body.days[2], startTime: '06:00', endTime: '14:00', station: 'FOH_SERVER' })
      .expect(201);
    sched = await gm.get(`/workforce/schedule/${store.id}/${week.id}`).expect(200);
    expect(sched.body.budget.needsApproval).toBe(true);
    await gm.post(`/workforce/schedule/${store.id}/${week.id}/publish`).expect(400);

    // Raising the budget instead lets it publish without approval.
    await owner.put('/budgets', { rows: [{ storeId: store.id, weekId: week.id, projectedSales: 10000, laborPct: 25, foodPct: 30 }] }).expect(200);
    const pub = await gm.post(`/workforce/schedule/${store.id}/${week.id}/publish`).expect(201);
    expect(pub.body.schedule.status).toBe('PUBLISHED');
    await gm.post(`/workforce/schedule/${store.id}/${week.id}/unpublish`, { reason: 'test cleanup' }).expect(201);
  });

  it('reports budget vs actual', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const res = await owner.get(`/reports/budget-vs-actual?fromWeekId=${fx.week(40).id}&toWeekId=${fx.week(42).id}`).expect(200);
    const row = res.body.rows.find((r: any) => r.week === 'W40' && r.store.startsWith('#7916'));
    expect(row).toMatchObject({ projectedSales: 30000, laborBudget: 7500, foodBudget: 8400 });
    const shift = api(app, await login(app, USERS.shift));
    await shift.get(`/reports/budget-vs-actual?fromWeekId=${fx.week(40).id}&format=xlsx`).expect(403);
  });
});
