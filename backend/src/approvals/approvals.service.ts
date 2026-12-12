import { Injectable } from '@nestjs/common';
import { ApprovalLevel, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { RbacService } from '../rbac/rbac.service';
import { BudgetsService } from '../budgets/budgets.service';

const RANK: Record<Role, number> = {
  OWNER: 5,
  DIR_OPS: 4,
  GM: 3,
  MUM: 3,
  ACCOUNTANT: 2,
  SHIFT_MGR: 1,
  VIEWER: 0,
};

/**
 * One queue of everything waiting on the signed-in user: paid outs and expense
 * requests at or below their approval level (including out-of-office
 * delegations), and uploaded invoices awaiting review or posting.
 */
@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly rbac: RbacService,
    private readonly budgets: BudgetsService,
  ) {}

  private async effectiveRole(user: any): Promise<Role> {
    let best: Role = user.primaryRole;
    const delegators = await this.prisma.user.findMany({
      where: { outOfOfficeDelegateId: user.id, status: 'ACTIVE' },
      select: { primaryRole: true },
    });
    for (const d of delegators) if (RANK[d.primaryRole] > RANK[best]) best = d.primaryRole;
    return best;
  }

  private levelsFor(role: Role): ApprovalLevel[] {
    if (role === Role.OWNER) return [ApprovalLevel.GM, ApprovalLevel.DIR_OPS, ApprovalLevel.OWNER];
    if (role === Role.DIR_OPS) return [ApprovalLevel.GM, ApprovalLevel.DIR_OPS];
    if (role === Role.GM || role === Role.MUM) return [ApprovalLevel.GM];
    return [];
  }

  async queue(user: any, storeId?: string) {
    const visible = this.auth.getVisibleStoreIds(user);
    const storeFilter: any =
      storeId && storeId !== 'ALL'
        ? (this.auth.assertStoreAccess(user, storeId), { storeId })
        : visible === 'ALL'
          ? {}
          : { storeId: { in: visible } };
    const role = await this.effectiveRole(user);
    const levels = this.levelsFor(role);
    const perms = await this.rbac.getPermissions(user);

    const canApprovePaidOuts = levels.length > 0 && perms.has('paidout.approve');
    const canApproveExpenses = levels.length > 0 && perms.has('expense.approve');
    const canReviewInvoices = perms.has('invoice.review') || perms.has('invoice.post');

    const [paidOuts, expenses, invoices] = await Promise.all([
      canApprovePaidOuts
        ? this.prisma.paidOut.findMany({
            where: {
              ...storeFilter,
              approvalStatus: 'PENDING',
              voidedAt: null,
              approvalRequiredLevel: { in: levels },
              recap: { status: { not: 'LOCKED' } },
            },
            include: {
              store: { select: { id: true, storeNo: true, city: true } },
              week: { select: { id: true, label: true } },
              nature: { select: { name: true } },
              createdBy: { select: { id: true, name: true, primaryRole: true } },
            },
            orderBy: { createdAt: 'asc' },
          })
        : [],
      canApproveExpenses
        ? this.prisma.expenseRequest.findMany({
            where: { ...storeFilter, status: 'SUBMITTED', requiredLevel: { in: levels } },
            include: {
              store: { select: { id: true, storeNo: true, city: true } },
              requester: { select: { id: true, name: true, primaryRole: true } },
            },
            orderBy: { createdAt: 'asc' },
          })
        : [],
      canReviewInvoices
        ? this.prisma.vendorInvoice.findMany({
            where: { ...storeFilter, status: { in: perms.has('invoice.post') ? ['UPLOADED', 'REVIEWED'] : ['UPLOADED'] } },
            include: { store: { select: { id: true, storeNo: true, city: true } } },
            orderBy: { createdAt: 'asc' },
          })
        : [],
    ]);

    const laborRequests = await this.budgets.pendingFor(user, storeFilter);

    const items = [
      ...paidOuts.map((p) => ({
        kind: 'PAID_OUT',
        id: p.id,
        storeId: p.storeId,
        store: p.store,
        amount: p.amount,
        title: `${p.nature.name}: ${p.description}`,
        detail: `${p.week.label} · ${new Date(p.date).toISOString().slice(0, 10)}${p.employeeName ? ' · ' + p.employeeName : ''}`,
        requestedBy: p.createdBy,
        level: p.approvalRequiredLevel,
        selfRequested: p.createdById === user.id,
        createdAt: p.createdAt,
        weekId: p.weekId,
      })),
      ...expenses.map((e) => ({
        kind: 'EXPENSE_REQUEST',
        id: e.id,
        storeId: e.storeId,
        store: e.store,
        amount: e.amount,
        title: `${e.vendor}: ${e.description}`,
        detail: `${e.category}${e.invoiceNumber ? ' · Inv ' + e.invoiceNumber : ''}`,
        requestedBy: e.requester,
        level: e.requiredLevel,
        selfRequested: e.requesterId === user.id,
        createdAt: e.createdAt,
      })),
      ...invoices.map((i) => ({
        kind: 'VENDOR_INVOICE',
        id: i.id,
        storeId: i.storeId,
        store: i.store,
        amount: i.total,
        title: `${i.vendorName} invoice ${i.invoiceNo}`,
        detail: `${i.status === 'UPLOADED' ? 'Needs review' : 'Reviewed — ready to post'} · ${i.date.toISOString().slice(0, 10)}${Array.isArray(i.parseWarnings) && (i.parseWarnings as any[]).length ? ` · ${(i.parseWarnings as any[]).length} warning(s)` : ''}`,
        requestedBy: null,
        level: i.status,
        selfRequested: false,
        createdAt: i.createdAt,
      })),
      // Schedules over their labor budget waiting for the Owner / Director.
      ...laborRequests.map((r) => ({
        kind: 'LABOR_BUDGET',
        id: r.id,
        storeId: r.storeId,
        store: r.store,
        amount: r.overage,
        title: `Labor over budget: ${r.week.label.slice(0, 3)} schedule`,
        detail: `Scheduled $${r.scheduledLabor.toFixed(2)} vs budget $${r.laborBudget.toFixed(2)} · ${r.reason}`,
        requestedBy: { id: r.requestedById, name: r.requestedByName, primaryRole: '' },
        level: 'BUDGET',
        selfRequested: r.requestedById === user.id,
        createdAt: r.createdAt,
        weekId: r.weekId,
      })),
    ];

    return {
      effectiveRole: role,
      delegated: role !== user.primaryRole,
      counts: {
        paidOuts: paidOuts.length,
        expenses: expenses.length,
        invoices: invoices.length,
        laborBudget: laborRequests.length,
        total: items.length,
        totalAmount: Math.round(items.reduce((a, i) => a + (i.amount || 0), 0) * 100) / 100,
      },
      items,
    };
  }

  /** Recent approval decisions (for the history panel). */
  async history(user: any, limit = 50) {
    const rows = await this.prisma.approval.findMany({
      orderBy: { decidedAt: 'desc' },
      take: Math.min(limit, 200),
    });
    const visible = this.auth.getVisibleStoreIds(user);
    if (visible === 'ALL') return rows;
    // Filter to objects in visible stores.
    const poIds = rows.filter((r) => r.objectType === 'PAID_OUT').map((r) => r.objectId);
    const exIds = rows.filter((r) => r.objectType === 'EXPENSE_REQUEST').map((r) => r.objectId);
    const [pos, exs] = await Promise.all([
      this.prisma.paidOut.findMany({ where: { id: { in: poIds } }, select: { id: true, storeId: true } }),
      this.prisma.expenseRequest.findMany({ where: { id: { in: exIds } }, select: { id: true, storeId: true } }),
    ]);
    const storeOf = new Map([...pos, ...exs].map((x) => [x.id, x.storeId]));
    return rows.filter((r) => visible.includes(storeOf.get(r.objectId) || ''));
  }
}
