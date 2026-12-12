/**
 * Platform reference data: permission catalog + system roles, approval rules,
 * vendors and accounts, expense categories, job titles and store hours.
 *
 * Idempotent — safe to run any number of times. Runs at the end of seed.ts
 * and on its own with:  npm run db:seed:platform
 */
import { PrismaClient } from '@prisma/client';
import { syncPermissionCatalog } from '../src/rbac/permission-catalog';
import { ensureDatabaseUrl } from '../src/prisma/prisma.service';

const VENDORS = [
  { name: 'McLane', type: 'FOOD', termsDays: 7, defaultGlCode: '5100', contactName: 'McLane Foodservice — Customer Care', phone: '(800) 299-1401' },
  { name: 'Brothers Produce', type: 'PRODUCE', termsDays: 7, defaultGlCode: '5150', contactName: 'Brothers Produce Order Desk' },
  { name: 'Local Produce', type: 'PRODUCE', termsDays: 0, defaultGlCode: '5150' },
  { name: 'Ecolab', type: 'SERVICE', termsDays: 30, defaultGlCode: '6900' },
  { name: 'NuCO2', type: 'SERVICE', termsDays: 30, defaultGlCode: '6900' },
  { name: 'Coca-Cola', type: 'FOOD', termsDays: 14, defaultGlCode: '5100' },
  { name: 'Comcast Business', type: 'SERVICE', termsDays: 30, defaultGlCode: '6500' },
  { name: 'Hood & Fire Protection', type: 'SERVICE', termsDays: 30, defaultGlCode: '6900' },
];

const CATEGORIES = [
  { name: 'Supplies and Maintenance', gl: '6900' },
  { name: 'Equipment & Facilities', gl: '6900' },
  { name: 'Technology and POS', gl: '6500' },
  { name: 'Utilities & Occupancy', gl: '6300' },
  { name: 'Local Store Marketing', gl: '6600' },
  { name: 'Licenses & Permits', gl: '6950' },
  { name: 'Food & Paper (Emergency Purchase)', gl: '5100' },
];

const JOB_TITLES = [
  { code: '5', name: 'Server', department: 'FOH', tipped: true, defaultRate: 2.13 },
  { code: '12', name: 'Host', department: 'FOH', tipped: false, defaultRate: 11.0 },
  { code: '7', name: 'Busser', department: 'FOH', tipped: true, defaultRate: 2.13 },
  { code: '4', name: 'Cook', department: 'BOH', tipped: false, defaultRate: 13.5 },
  { code: '6', name: 'Dishwasher', department: 'BOH', tipped: false, defaultRate: 11.0 },
  { code: '55', name: 'Diamond Shift Coord.', department: 'MGMT', tipped: false, defaultRate: 15.0 },
  { code: '51', name: 'Hourly GM', department: 'MGMT', tipped: false, defaultRate: 18.0 },
];

// Matches frontend TabKey (DASHBOARD excluded — it's the launcher itself, not a card on it).
const DASHBOARD_CARDS = [
  'APPROVALS', 'RECAP', 'INVENTORY', 'PAYABLES', 'PAYROLL', 'WORKFORCE',
  'FINANCIALS', 'PERFORMANCE', 'SUMMARY', 'REPORTS', 'EXPENSES', 'MEMOS', 'ADMIN', 'BUDGETS'
];

export async function seedPlatform(prisma: PrismaClient) {
  await syncPermissionCatalog(prisma);

  for (const objectType of ['PAID_OUT', 'EXPENSE_REQUEST']) {
    for (const [level, maxAmount] of [
      ['GM', 100],
      ['DIR_OPS', 1000],
      ['OWNER', null],
    ] as const) {
      await prisma.approvalRule.upsert({
        where: { objectType_level: { objectType, level } },
        update: {},
        create: { objectType, level, maxAmount, active: true, updatedBy: 'seed' },
      });
    }
  }

  const stores = await prisma.store.findMany();
  for (const v of VENDORS) {
    const vendor = await prisma.vendor.upsert({ where: { name: v.name }, update: {}, create: v });
    if (v.name === 'McLane' || v.name === 'Brothers Produce') {
      for (const s of stores) {
        const accountNo = `${v.name === 'McLane' ? 'MCL' : 'BRP'}-${s.storeNo}`;
        await prisma.vendorAccount.upsert({
          where: { vendorId_accountNo: { vendorId: vendor.id, accountNo } },
          update: {},
          create: { vendorId: vendor.id, storeId: s.id, accountNo, notes: `Customer account for #${s.storeNo}` },
        });
      }
    }
  }
  // Link existing invoices to vendor records by name.
  for (const v of await prisma.vendor.findMany()) {
    await prisma.vendorInvoice.updateMany({
      where: { vendorId: null, vendorName: { equals: v.name, mode: 'insensitive' } },
      data: { vendorId: v.id, termsDays: v.termsDays },
    });
  }
  // Due dates for invoices recorded before AP tracking existed.
  const undated = await prisma.vendorInvoice.findMany({ where: { dueDate: null } });
  for (const inv of undated) {
    await prisma.vendorInvoice.update({
      where: { id: inv.id },
      data: { dueDate: new Date(inv.date.getTime() + (inv.termsDays ?? 14) * 86400000) },
    });
  }

  const gls = await prisma.glAccount.findMany();
  for (let i = 0; i < CATEGORIES.length; i++) {
    const c = CATEGORIES[i];
    await prisma.expenseCategory.upsert({
      where: { name: c.name },
      update: {},
      create: { name: c.name, glAccountId: gls.find((g) => g.code === c.gl)?.id || null, sortOrder: i },
    });
  }

  for (let i = 0; i < JOB_TITLES.length; i++) {
    const t = JOB_TITLES[i];
    await prisma.jobTitle.upsert({ where: { code: t.code }, update: {}, create: { ...t, sortOrder: i } });
  }

  // One row per manageable Dashboard card (frontend TabKey, DASHBOARD excluded) in the
  // order the sidebar used to show them. `update: {}` keeps this idempotent without
  // clobbering an admin's later edits on reseed.
  for (let i = 0; i < DASHBOARD_CARDS.length; i++) {
    const key = DASHBOARD_CARDS[i];
    await prisma.dashboardCardConfig.upsert({ where: { key }, update: {}, create: { key, active: true, sortOrder: i } });
  }

  // Store hours: travel-center stores (#8594 Tulsa, #9318 Lake Charles) are 24h; others 6am–11pm.
  for (const s of stores) {
    const open24h = ['8594', '9318'].includes(s.storeNo);
    for (let d = 0; d < 7; d++) {
      await prisma.storeHours.upsert({
        where: { storeId_dayOfWeek: { storeId: s.id, dayOfWeek: d } },
        update: {},
        create: {
          storeId: s.id,
          dayOfWeek: d,
          opensAt: '06:00',
          closesAt: d === 5 || d === 6 ? '00:00' : '23:00',
          open24h,
          closed: false,
        },
      });
    }
  }

  // Employees seeded before status history existed get an initial entry.
  const employees = await prisma.employee.findMany({ include: { statusHistory: { take: 1 } } });
  for (const e of employees) {
    if (e.statusHistory.length === 0) {
      await prisma.employeeStatusHistory.create({
        data: { employeeId: e.id, fromStatus: null, toStatus: e.status, effectiveOn: e.hireDate, reason: 'Initial record' },
      });
    }
  }

  console.log('Platform reference data seeded (roles, approval rules, vendors, categories, job titles, store hours).');
}

if (require.main === module) {
  ensureDatabaseUrl();
  const prisma = new PrismaClient();
  seedPlatform(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
