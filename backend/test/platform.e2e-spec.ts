import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { api, createApp, login, USERS } from './helpers';

describe('Platform: health, RBAC, master data, notifications', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('GET /health reports the database is up (no login needed)', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'ok' });
  });

  it('/auth/me includes the effective permissions', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const shift = api(app, await login(app, USERS.shift));
    const me = await owner.get('/auth/me').expect(200);
    expect(me.body.permissions).toEqual(expect.arrayContaining(['role.manage', 'invoice.post']));
    const sm = await shift.get('/auth/me').expect(200);
    expect(sm.body.permissions).toContain('paidout.create');
    expect(sm.body.permissions).not.toContain('invoice.post');
    expect(sm.body.passwordHash).toBeUndefined();
  });

  describe('roles & permissions', () => {
    it('blocks role management without the permission', async () => {
      const shift = api(app, await login(app, USERS.shift));
      await shift.get('/rbac/roles').expect(403);
      await shift.post('/rbac/roles', { name: 'Nope', baseRole: 'GM' }).expect(403);
    });

    it('lets the Owner create a custom role, change its permissions and assign it', async () => {
      const owner = api(app, await login(app, USERS.owner));
      const roles = await owner.get('/rbac/roles').expect(200);
      expect(roles.body.filter((r: any) => r.isSystem)).toHaveLength(7);

      const created = await owner
        .post('/rbac/roles', { name: 'Area Coach', baseRole: 'GM', description: 'Coaching only' })
        .expect(201);
      expect(created.body.key).toBe('CUSTOM_AREA_COACH');
      await owner.post('/rbac/roles', { name: 'Area Coach', baseRole: 'GM' }).expect(400);

      await owner
        .put(`/rbac/roles/${created.body.id}/permissions`, { permissionKeys: ['recap.view', 'report.view', 'report.export'] })
        .expect(200);
      await owner.put(`/rbac/roles/${created.body.id}/permissions`, { permissionKeys: ['not.real'] }).expect(400);

      const users = await owner.get('/auth/users').expect(200);
      const viewer = users.body.find((u: any) => u.primaryRole === 'VIEWER') || users.body.find((u: any) => u.email === USERS.shift);
      await owner.patch(`/rbac/users/${viewer.id}/role`, { roleId: created.body.id }).expect(200);

      const after = await owner.get('/rbac/roles').expect(200);
      const coach = after.body.find((r: any) => r.id === created.body.id);
      expect(coach.userCount).toBe(1);
      expect(coach.permissionKeys.sort()).toEqual(['recap.view', 'report.export', 'report.view']);

      // A role still in use cannot be deleted; system roles never can.
      await owner.delete(`/rbac/roles/${created.body.id}`).expect(400);
      const ownerRole = after.body.find((r: any) => r.key === 'OWNER');
      await owner.delete(`/rbac/roles/${ownerRole.id}`).expect(400);
      await owner.put(`/rbac/roles/${ownerRole.id}/permissions`, { permissionKeys: ['recap.view'] }).expect(400);

      // Put the user back on their system role so other tests are unaffected.
      const systemRole = after.body.find((r: any) => r.key === viewer.primaryRole);
      await owner.patch(`/rbac/users/${viewer.id}/role`, { roleId: systemRole.id }).expect(200);
      await owner.delete(`/rbac/roles/${created.body.id}`).expect(200);
    });
  });

  describe('master data', () => {
    it('manages vendors and accounts, rejecting duplicates', async () => {
      const acct = api(app, await login(app, USERS.accountant));
      const gm = api(app, await login(app, USERS.gm));
      const list = await acct.get('/master-data/vendors').expect(200);
      expect(list.body.map((v: any) => v.name)).toEqual(expect.arrayContaining(['McLane', 'Brothers Produce']));

      await gm.post('/master-data/vendors', { name: 'Blocked Vendor' }).expect(403);
      const v = await acct.post('/master-data/vendors', { name: 'Test Linen Co', type: 'SERVICE', termsDays: 21 }).expect(201);
      await acct.post('/master-data/vendors', { name: 'Test Linen Co' }).expect(400);
      await acct.post(`/master-data/vendors/${v.body.id}/accounts`, { accountNo: 'LIN-001' }).expect(201);
      await acct.post(`/master-data/vendors/${v.body.id}/accounts`, { accountNo: 'LIN-001' }).expect(400);
      const upd = await acct.patch(`/master-data/vendors/${v.body.id}`, { active: false }).expect(200);
      expect(upd.body.active).toBe(false);
    });

    it('validates and saves store hours', async () => {
      const owner = api(app, await login(app, USERS.owner));
      const stores = await owner.get('/master/stores').expect(200);
      const id = stores.body[0].id;
      const hours = await owner.get(`/master-data/stores/${id}/hours`).expect(200);
      expect(hours.body).toHaveLength(7);
      await owner.put(`/master-data/stores/${id}/hours`, { days: [{ dayOfWeek: 1, opensAt: '25:00', closesAt: '22:00' }] }).expect(400);
      const saved = await owner
        .put(`/master-data/stores/${id}/hours`, { days: [{ dayOfWeek: 1, opensAt: '05:30', closesAt: '23:30' }] })
        .expect(200);
      expect(saved.body[1]).toMatchObject({ opensAt: '05:30', closesAt: '23:30' });
      const shift = api(app, await login(app, USERS.shift));
      await shift.put(`/master-data/stores/${id}/hours`, { days: [] }).expect(403);
    });

    it('keeps the GM limit at or below the Director limit', async () => {
      const owner = api(app, await login(app, USERS.owner));
      await owner
        .put('/master-data/approval-rules', { rules: [{ objectType: 'PAID_OUT', level: 'GM', maxAmount: 5000 }] })
        .expect(400);
      const dir = api(app, await login(app, USERS.dirops));
      await dir.put('/master-data/approval-rules', { rules: [] }).expect(403);
    });
  });

  it('lists notifications and marks them read', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const count = await owner.get('/notifications/unread-count').expect(200);
    expect(typeof count.body.count).toBe('number');
    await owner.post('/notifications/read-all').expect(201);
    const after = await owner.get('/notifications/unread-count').expect(200);
    expect(after.body.count).toBe(0);
  });
});
