import { PrismaClient, Role } from '@prisma/client';

/**
 * Single source of truth for permission keys and the default grants of the
 * seven system roles. `syncPermissionCatalog` is idempotent: it upserts every
 * permission and creates each system role once. Grants are only written when a
 * system role is first created, so edits an Owner makes in the Role editor are
 * never overwritten on restart or re-seed.
 */

export interface PermissionDef {
  key: string;
  module: string;
  label: string;
  description?: string;
  roles: Role[];
}

const ALL: Role[] = [
  Role.OWNER,
  Role.DIR_OPS,
  Role.ACCOUNTANT,
  Role.GM,
  Role.MUM,
  Role.SHIFT_MGR,
  Role.VIEWER,
];
const STORE_OPS: Role[] = [Role.OWNER, Role.DIR_OPS, Role.GM, Role.MUM, Role.SHIFT_MGR];
const MANAGERS: Role[] = [Role.OWNER, Role.DIR_OPS, Role.GM, Role.MUM];
const LEADERSHIP: Role[] = [Role.OWNER, Role.DIR_OPS];
const FINANCE: Role[] = [Role.OWNER, Role.ACCOUNTANT];

export const PERMISSIONS: PermissionDef[] = [
  // Weekly Recap
  { key: 'recap.view', module: 'Weekly Recap', label: 'View weekly recaps', roles: ALL },
  { key: 'recap.edit', module: 'Weekly Recap', label: 'Enter recap figures', roles: STORE_OPS },
  { key: 'recap.review', module: 'Weekly Recap', label: 'Mark weeks reviewed', roles: [Role.OWNER, Role.DIR_OPS, Role.MUM] },
  { key: 'recap.lock', module: 'Weekly Recap', label: 'Lock and reopen weeks', roles: LEADERSHIP },

  // Paid outs / paid ins
  { key: 'paidout.create', module: 'Paid Outs & Paid Ins', label: 'Record paid outs', roles: STORE_OPS },
  { key: 'paidout.approve', module: 'Paid Outs & Paid Ins', label: 'Approve paid outs (within limit)', roles: MANAGERS },
  { key: 'paidout.void', module: 'Paid Outs & Paid Ins', label: 'Void paid outs', roles: LEADERSHIP },
  { key: 'paidin.void', module: 'Paid Outs & Paid Ins', label: 'Edit and void paid ins', roles: MANAGERS },

  // Expenses
  { key: 'expense.create', module: 'Expenses', label: 'Submit expense requests', roles: ALL.filter((r) => r !== Role.VIEWER) },
  { key: 'expense.approve', module: 'Expenses', label: 'Approve expense requests (within limit)', roles: MANAGERS },
  { key: 'expense.pay', module: 'Expenses', label: 'Record expense payment and booking', roles: FINANCE },

  // Accounts payable
  { key: 'invoice.view', module: 'Accounts Payable', label: 'View vendor invoices and AP aging', roles: ALL },
  { key: 'invoice.upload', module: 'Accounts Payable', label: 'Upload vendor invoices (PDF/CSV)', roles: [...STORE_OPS, Role.ACCOUNTANT] },
  { key: 'invoice.review', module: 'Accounts Payable', label: 'Review uploaded invoices', roles: [...MANAGERS, Role.ACCOUNTANT] },
  { key: 'invoice.post', module: 'Accounts Payable', label: 'Post invoices to the recap/ledger', roles: [...FINANCE, Role.DIR_OPS] },
  { key: 'invoice.pay', module: 'Accounts Payable', label: 'Record invoice payments', roles: FINANCE },
  { key: 'invoice.void', module: 'Accounts Payable', label: 'Void invoices', roles: [...FINANCE, Role.DIR_OPS] },

  // Inventory
  { key: 'inventory.count', module: 'Inventory', label: 'Enter monthly counts', roles: STORE_OPS },
  { key: 'inventory.close', module: 'Inventory', label: 'Close and reopen monthly counts', roles: [...LEADERSHIP, Role.ACCOUNTANT] },
  { key: 'inventory.override', module: 'Inventory', label: 'Override opening inventory / net sales', roles: [...LEADERSHIP, Role.ACCOUNTANT] },

  // Reports
  { key: 'report.view', module: 'Reports', label: 'View reports', roles: ALL },
  { key: 'report.export', module: 'Reports', label: 'Export reports (XLSX/CSV)', roles: [...MANAGERS, Role.ACCOUNTANT] },

  // Employees & scheduling
  { key: 'employee.view', module: 'Employees & Scheduling', label: 'View employees', roles: [...STORE_OPS, Role.ACCOUNTANT] },
  { key: 'employee.manage', module: 'Employees & Scheduling', label: 'Add/edit employees and status', roles: MANAGERS },
  { key: 'employee.rates', module: 'Employees & Scheduling', label: 'Change pay rates and salaries', roles: [...LEADERSHIP, Role.ACCOUNTANT, Role.GM] },
  { key: 'schedule.edit', module: 'Employees & Scheduling', label: 'Build and edit schedules', roles: STORE_OPS },
  { key: 'schedule.publish', module: 'Employees & Scheduling', label: 'Publish / unpublish schedules', roles: MANAGERS },

  // Labor & food cost budgets
  { key: 'budget.manage', module: 'Labor & Food Cost', label: 'Set weekly projected sales, labor and food cost budgets', roles: LEADERSHIP },
  { key: 'budget.approve', module: 'Labor & Food Cost', label: 'Approve schedules that go over the labor budget', roles: LEADERSHIP },

  // Administration
  { key: 'user.manage', module: 'Administration', label: 'Manage users and store assignments', roles: LEADERSHIP },
  { key: 'role.manage', module: 'Administration', label: 'Manage roles and permissions', roles: [Role.OWNER] },
  { key: 'store.manage', module: 'Administration', label: 'Manage stores and store hours', roles: LEADERSHIP },
  { key: 'masterdata.manage', module: 'Administration', label: 'Manage GL accounts, categories, natures, job titles', roles: [...LEADERSHIP, Role.ACCOUNTANT] },
  { key: 'vendor.manage', module: 'Administration', label: 'Manage vendors and vendor accounts', roles: [...LEADERSHIP, Role.ACCOUNTANT] },
  { key: 'approvalrule.manage', module: 'Administration', label: 'Change approval limits', roles: [Role.OWNER] },
  { key: 'audit.view', module: 'Administration', label: 'View the audit log', roles: [...LEADERSHIP, Role.ACCOUNTANT] },
  { key: 'dashboardcards.manage', module: 'Administration', label: 'Manage dashboard cards shown to users', roles: LEADERSHIP },
];

export const SYSTEM_ROLE_NAMES: Record<Role, { name: string; description: string }> = {
  OWNER: { name: 'Owner', description: 'Full access to every store, entity and setting.' },
  DIR_OPS: { name: 'Director of Operations', description: 'All stores; approves up to the Director limit; locks weeks.' },
  ACCOUNTANT: { name: 'Accountant', description: 'All stores read; pays and books expenses and invoices.' },
  GM: { name: 'General Manager', description: 'Assigned stores; approves up to the GM limit.' },
  MUM: { name: 'Multi-Unit Manager', description: 'Several assigned stores; reviews weeks.' },
  SHIFT_MGR: { name: 'Shift Manager', description: 'Assigned store; enters figures and paid outs.' },
  VIEWER: { name: 'Viewer', description: 'Read-only access to assigned stores.' },
};

export async function syncPermissionCatalog(prisma: PrismaClient) {
  for (let i = 0; i < PERMISSIONS.length; i++) {
    const p = PERMISSIONS[i];
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { module: p.module, label: p.label, description: p.description ?? null, sortOrder: i },
      create: { key: p.key, module: p.module, label: p.label, description: p.description ?? null, sortOrder: i },
    });
  }

  for (const role of Object.values(Role)) {
    const existing = await prisma.roleDefinition.findUnique({ where: { key: role } });
    if (!existing) {
      const meta = SYSTEM_ROLE_NAMES[role];
      await prisma.roleDefinition.create({
        data: {
          key: role,
          name: meta.name,
          description: meta.description,
          isSystem: true,
          baseRole: role,
          permissions: {
            create: PERMISSIONS.filter((p) => p.roles.includes(role)).map((p) => ({
              permissionKey: p.key,
            })),
          },
        },
      });
      continue;
    }

    // The role already exists (e.g. this is a later deploy that added a new
    // permission to the catalog) — back-fill only the links it's missing.
    // Never touches a link that's already there, so an admin who deliberately
    // revoked a default grant via the Roles screen keeps that choice; this
    // only grants brand-new permissions their catalog-default roles, same as
    // a fresh install would have gotten them.
    const linked = await prisma.rolePermission.findMany({ where: { roleId: existing.id }, select: { permissionKey: true } });
    const linkedKeys = new Set(linked.map((l) => l.permissionKey));
    const missing = PERMISSIONS.filter((p) => p.roles.includes(role) && !linkedKeys.has(p.key));
    if (missing.length) {
      await prisma.rolePermission.createMany({
        data: missing.map((p) => ({ roleId: existing.id, permissionKey: p.key })),
      });
    }
  }
}
