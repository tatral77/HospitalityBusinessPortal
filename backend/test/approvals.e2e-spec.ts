import { INestApplication } from '@nestjs/common';
import { api, createApp, login, USERS } from './helpers';
import { Fixtures, loadFixtures } from './fixtures';

describe('Approvals: configurable limits, queue, void, notifications, attachments', () => {
  let app: INestApplication;
  let fx: Fixtures;
  const WEEK = 47;

  beforeAll(async () => {
    app = await createApp();
    fx = await loadFixtures(app);
  });
  afterAll(async () => {
    await app.close();
  });

  it('routes a paid out by the approval rules and lets the approver decide it from the queue', async () => {
    const gm = api(app, await login(app, USERS.gm));
    const dir = api(app, await login(app, USERS.dirops));
    const store = fx.stores['7916'];
    const week = fx.week(WEEK);

    const recap = await gm
      .post(`/recaps/store/${store.id}/week/${week.id}/paid-outs`, {
        date: fx.dayIn(WEEK),
        amount: 150,
        natureId: fx.natures.paidOut.MAINTENANCE.id,
        description: 'Plumber call-out (e2e)',
      })
      .expect(201);
    const po = recap.body.paidOuts.find((p: any) => p.description === 'Plumber call-out (e2e)');
    expect(po).toMatchObject({ approvalStatus: 'PENDING', approvalRequiredLevel: 'DIR_OPS' });

    const notes = await dir.get('/notifications?unreadOnly=true').expect(200);
    expect(notes.body.some((n: any) => n.type === 'PAID_OUT_PENDING' && n.body.includes('Plumber call-out'))).toBe(true);

    const queue = await dir.get('/approvals/queue').expect(200);
    expect(queue.body.items.some((i: any) => i.kind === 'PAID_OUT' && i.id === po.id)).toBe(true);
    const gmQueue = await gm.get('/approvals/queue').expect(200);
    expect(gmQueue.body.items.some((i: any) => i.id === po.id)).toBe(false);

    await dir.post(`/recaps/paid-outs/${po.id}/decide`, { decision: 'APPROVED' }).expect(201);
    const gmNotes = await gm.get('/notifications').expect(200);
    expect(gmNotes.body.some((n: any) => n.type === 'PAID_OUT_DECIDED')).toBe(true);
  });

  it('raising the GM limit lets the GM approve larger paid outs at entry', async () => {
    const owner = api(app, await login(app, USERS.owner));
    const gm = api(app, await login(app, USERS.gm));
    const store = fx.stores['7916'];
    const week = fx.week(WEEK);
    await owner
      .put('/master-data/approval-rules', { rules: [{ objectType: 'PAID_OUT', level: 'GM', maxAmount: 250 }] })
      .expect(200);
    try {
      const recap = await gm
        .post(`/recaps/store/${store.id}/week/${week.id}/paid-outs`, {
          date: fx.dayIn(WEEK),
          amount: 200,
          natureId: fx.natures.paidOut.OFFICE_SUPPLY.id,
          description: 'Printer toner (e2e)',
        })
        .expect(201);
      const po = recap.body.paidOuts.find((p: any) => p.description === 'Printer toner (e2e)');
      expect(po).toMatchObject({ approvalStatus: 'APPROVED', approvalRequiredLevel: 'GM' });
      expect(po.approvalComment).toContain('$250');
    } finally {
      await owner
        .put('/master-data/approval-rules', { rules: [{ objectType: 'PAID_OUT', level: 'GM', maxAmount: 100 }] })
        .expect(200);
    }
  });

  it('voids a paid out: it stays on record but stops counting', async () => {
    const shift = api(app, await login(app, USERS.shift));
    const owner = api(app, await login(app, USERS.owner));
    const store = fx.stores['7916'];
    const week = fx.week(WEEK);

    const before = await owner.get(`/recaps/store/${store.id}/week/${week.id}`).expect(200);
    const added = await shift
      .post(`/recaps/store/${store.id}/week/${week.id}/paid-outs`, {
        date: fx.dayIn(WEEK),
        amount: 40,
        natureId: fx.natures.paidOut.FOOD_PAID_OUT.id,
        description: 'Lemons (e2e)',
      })
      .expect(201);
    const po = added.body.paidOuts.find((p: any) => p.description === 'Lemons (e2e)');
    expect(added.body.computed.totalPaidOuts).toBeCloseTo(before.body.computed.totalPaidOuts + 40, 2);

    // Approve it, so the shift manager can no longer void it.
    const gm = api(app, await login(app, USERS.gm));
    await gm.post(`/recaps/paid-outs/${po.id}/decide`, { decision: 'APPROVED' }).expect(201);
    await shift.post(`/recaps/paid-outs/${po.id}/void`, { reason: 'duplicate' }).expect(403);
    await owner.post(`/recaps/paid-outs/${po.id}/void`, { reason: '' }).expect(400);

    const voided = await owner.post(`/recaps/paid-outs/${po.id}/void`, { reason: 'Entered twice' }).expect(201);
    const vpo = voided.body.paidOuts.find((p: any) => p.id === po.id);
    expect(vpo.voidReason).toBe('Entered twice');
    expect(vpo.voidedBy.name).toBeTruthy();
    expect(voided.body.computed.totalPaidOuts).toBeCloseTo(before.body.computed.totalPaidOuts, 2);
    await owner.post(`/recaps/paid-outs/${po.id}/void`, { reason: 'again' }).expect(400);
  });

  it('edits a pending paid out and re-routes it when the amount changes', async () => {
    const shift = api(app, await login(app, USERS.shift));
    const store = fx.stores['7916'];
    const week = fx.week(WEEK);
    const added = await shift
      .post(`/recaps/store/${store.id}/week/${week.id}/paid-outs`, {
        date: fx.dayIn(WEEK),
        amount: 60,
        natureId: fx.natures.paidOut.OTHER.id,
        description: 'Window cleaning (e2e)',
      })
      .expect(201);
    const po = added.body.paidOuts.find((p: any) => p.description === 'Window cleaning (e2e)');
    expect(po.approvalRequiredLevel).toBe('GM');
    const edited = await shift.patch(`/recaps/paid-outs/${po.id}`, { amount: 1500 }).expect(200);
    const epo = edited.body.paidOuts.find((p: any) => p.id === po.id);
    expect(epo).toMatchObject({ amount: 1500, approvalRequiredLevel: 'OWNER', approvalStatus: 'PENDING' });
  });

  it('edits and voids paid ins', async () => {
    const gm = api(app, await login(app, USERS.gm));
    const store = fx.stores['7916'];
    const week = fx.week(WEEK);
    const added = await gm
      .post(`/recaps/store/${store.id}/week/${week.id}/paid-ins`, {
        date: fx.dayIn(WEEK),
        amount: 25,
        natureId: fx.natures.paidIn.OTHER_PAID_IN.id,
        description: 'Vending refund (e2e)',
      })
      .expect(201);
    const pi = added.body.paidIns.find((p: any) => p.description === 'Vending refund (e2e)');
    const edited = await gm.patch(`/recaps/paid-ins/${pi.id}`, { amount: 30 }).expect(200);
    expect(edited.body.paidIns.find((p: any) => p.id === pi.id).amount).toBe(30);
    const total = edited.body.computed.totalPaidIns;
    const voided = await gm.post(`/recaps/paid-ins/${pi.id}/void`, { reason: 'Wrong store' }).expect(201);
    expect(voided.body.computed.totalPaidIns).toBeCloseTo(total - 30, 2);
  });

  it('stores a receipt attachment on a paid out and serves it back', async () => {
    const shift = api(app, await login(app, USERS.shift));
    const store = fx.stores['7916'];
    const week = fx.week(WEEK);
    const added = await shift
      .post(`/recaps/store/${store.id}/week/${week.id}/paid-outs`, {
        date: fx.dayIn(WEEK),
        amount: 12.5,
        natureId: fx.natures.paidOut.OFFICE_SUPPLY.id,
        description: 'Tape (e2e)',
      })
      .expect(201);
    const po = added.body.paidOuts.find((p: any) => p.description === 'Tape (e2e)');
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64',
    );
    const up = await shift
      .upload(`/attachments/PAID_OUT/${po.id}`)
      .attach('file', png, { filename: 'receipt.png', contentType: 'image/png' })
      .expect(201);
    expect(up.body).toMatchObject({ fileName: 'receipt.png', mimeType: 'image/png' });
    expect(up.body.storageKey).toBeUndefined();

    await shift
      .upload(`/attachments/PAID_OUT/${po.id}`)
      .attach('file', Buffer.from('MZ'), { filename: 'evil.exe', contentType: 'application/x-msdownload' })
      .expect(400);

    const list = await shift.get(`/attachments?objectType=PAID_OUT&objectId=${po.id}`).expect(200);
    expect(list.body).toHaveLength(1);
    const dl = await shift.get(`/attachments/${up.body.id}/download`).expect(200);
    expect(dl.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(dl.body, png)).toBe(0);

    // A GM at a different store cannot read it.
    const gmOther = api(app, await login(app, 'gm.lakecharles@lonestarhospitality.com'));
    await gmOther.get(`/attachments/${up.body.id}/download`).expect(403);
  });
});
