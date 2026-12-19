import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { RbacService } from '../rbac/rbac.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RecapService } from '../recap/recap.service';

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface BudgetRowInput {
  storeId: string;
  weekId: string;
  projectedSales: number;
  laborPct: number;
  foodPct: number;
  notes?: string;
}

/**
 * Weekly labor & food cost budgets (set by Owner / Director of Operations from
 * projected sales) and the approval GMs need when a schedule goes over the
 * labor budget.
 */
@Injectable()
export class BudgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly rbac: RbacService,
    private readonly notifications: NotificationsService,
    private readonly recap: RecapService,
  ) {}

  /** Weeks from one Denny's week to another, inclusive, in order. */
  private async weekRange(fromWeekId: string, toWeekId: string) {
    const [from, to] = await Promise.all([
      this.prisma.dennysWeek.findUnique({ where: { id: fromWeekId } }),
      this.prisma.dennysWeek.findUnique({ where: { id: toWeekId || fromWeekId } }),
    ]);
    if (!from || !to) throw new NotFoundException('Choose a valid week range.');
    const [a, b] = from.startsAt <= to.startsAt ? [from, to] : [to, from];
    const weeks = await this.prisma.dennysWeek.findMany({
      where: { startsAt: { gte: a.startsAt, lte: b.startsAt } },
      orderBy: { startsAt: 'asc' },
    });
    if (weeks.length > 53) throw new BadRequestException('Choose at most 53 weeks at a time.');
    return weeks;
  }

  /** Average net sale of the store's last 4 recapped weeks before `before`, as a projection hint. */
  private async suggestedSales(storeId: string, before: Date): Promise<number | null> {
    const recaps = await this.prisma.weeklyRecap.findMany({
      where: { storeId, netSale: { gt: 0 }, week: { startsAt: { lt: before } } },
      include: { week: { select: { startsAt: true } } },
      orderBy: { week: { startsAt: 'desc' } },
      take: 4,
    });
    if (!recaps.length) return null;
    return round2(recaps.reduce((a, r) => a + r.netSale, 0) / recaps.length);
  }

  private scheduledLabor(storeId: string, weekId: string) {
    return this.prisma.scheduleShift
      .aggregate({ where: { storeId, weekId }, _sum: { laborCost: true } })
      .then((r) => round2(r._sum.laborCost || 0));
  }

  /** Grid for the settings screen: every selected store x week with its budget or suggested values. */
  async grid(user: any, q: { storeIds: string[]; fromWeekId: string; toWeekId: string }) {
    if (!q.storeIds?.length) throw new BadRequestException('Choose at least one store.');
    if (!q.fromWeekId) throw new BadRequestException('Choose a week or a week range.');
    for (const id of q.storeIds) this.auth.assertStoreAccess(user, id);
    const [stores, weeks] = await Promise.all([
      this.prisma.store.findMany({ where: { id: { in: q.storeIds } }, orderBy: { storeNo: 'asc' } }),
      this.weekRange(q.fromWeekId, q.toWeekId),
    ]);
    const weekIds = weeks.map((w) => w.id);
    const [budgets, recaps, labor, forecasts] = await Promise.all([
      this.prisma.weeklyBudget.findMany({ where: { storeId: { in: q.storeIds }, weekId: { in: weekIds } } }),
      this.prisma.weeklyRecap.findMany({
        where: { storeId: { in: q.storeIds }, weekId: { in: weekIds } },
        select: { storeId: true, weekId: true, status: true },
      }),
      this.prisma.scheduleShift.groupBy({
        by: ['storeId', 'weekId'],
        where: { storeId: { in: q.storeIds }, weekId: { in: weekIds } },
        _sum: { laborCost: true },
      }),
      this.prisma.salesForecast.findMany({
        where: { storeId: { in: q.storeIds }, weekId: { in: weekIds }, active: true },
        select: { storeId: true, weekId: true, conservative: true, base: true, optimistic: true, selected: true },
      }),
    ]);
    const suggestionCache = new Map<string, number | null>();
    const rows = [];
    for (const s of stores) {
      for (const w of weeks) {
        const b = budgets.find((x) => x.storeId === s.id && x.weekId === w.id);
        const key = `${s.id}|${w.id}`;
        if (!suggestionCache.has(key)) suggestionCache.set(key, b ? null : await this.suggestedSales(s.id, w.startsAt));
        rows.push({
          storeId: s.id,
          storeNo: s.storeNo,
          storeName: `#${s.storeNo} ${s.city}`,
          weekId: w.id,
          weekLabel: w.label,
          weekNo: w.weekNo,
          locked: recaps.find((r) => r.storeId === s.id && r.weekId === w.id)?.status === 'LOCKED',
          saved: !!b,
          projectedSales: b?.projectedSales ?? null,
          suggestedSales: suggestionCache.get(key) ?? null,
          forecast: forecasts.find((x) => x.storeId === s.id && x.weekId === w.id) ?? null,
          laborPct: b?.laborPct ?? s.targetLaborPct,
          laborBudget: b?.laborBudget ?? null,
          foodPct: b?.foodPct ?? s.targetFoodPct,
          foodBudget: b?.foodBudget ?? null,
          notes: b?.notes ?? '',
          setByName: b?.setByName ?? null,
          updatedAt: b?.updatedAt ?? null,
          scheduledLabor: round2(labor.find((x) => x.storeId === s.id && x.weekId === w.id)?._sum.laborCost || 0),
        });
      }
    }
    return { weeks: weeks.map((w) => ({ id: w.id, label: w.label })), rows };
  }

  /** Save many store x week budgets at once. Locked weeks are refused. */
  async save(user: any, rows: BudgetRowInput[]) {
    if (!Array.isArray(rows) || rows.length === 0) throw new BadRequestException('Nothing to save.');
    if (rows.length > 600) throw new BadRequestException('Save at most 600 rows at a time.');
    const clean = rows.map((r, i) => {
      const where = `Row ${i + 1}`;
      if (!r.storeId || !r.weekId) throw new BadRequestException(`${where}: store and week are required.`);
      this.auth.assertStoreAccess(user, r.storeId);
      const projectedSales = round2(Number(r.projectedSales));
      const laborPct = round2(Number(r.laborPct));
      const foodPct = round2(Number(r.foodPct));
      if (!(projectedSales > 0) || projectedSales > 10_000_000) {
        throw new BadRequestException(`${where}: projected weekly sales must be more than $0.`);
      }
      if (!(laborPct > 0) || laborPct > 100) throw new BadRequestException(`${where}: labor % must be between 0 and 100.`);
      if (!(foodPct > 0) || foodPct > 100) throw new BadRequestException(`${where}: food cost % must be between 0 and 100.`);
      return {
        storeId: r.storeId,
        weekId: r.weekId,
        projectedSales,
        laborPct,
        laborBudget: round2((projectedSales * laborPct) / 100),
        foodPct,
        foodBudget: round2((projectedSales * foodPct) / 100),
        notes: r.notes?.trim() || null,
      };
    });
    const locked = await this.prisma.weeklyRecap.findMany({
      where: { status: 'LOCKED', OR: clean.map((r) => ({ storeId: r.storeId, weekId: r.weekId })) },
      include: { store: { select: { storeNo: true } }, week: { select: { label: true } } },
    });
    if (locked.length) {
      throw new BadRequestException(
        `These weeks are locked and cannot get a new budget: ${locked.map((l) => `#${l.store.storeNo} ${l.week.label.slice(0, 3)}`).join(', ')}.`,
      );
    }

    const before = await this.prisma.weeklyBudget.findMany({
      where: { OR: clean.map((r) => ({ storeId: r.storeId, weekId: r.weekId })) },
    });
    await this.prisma.$transaction(
      clean.map((r) =>
        this.prisma.weeklyBudget.upsert({
          where: { storeId_weekId: { storeId: r.storeId, weekId: r.weekId } },
          update: { ...r, setById: user.id, setByName: user.name },
          create: { ...r, setById: user.id, setByName: user.name },
        }),
      ),
    );
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'WEEKLY_BUDGET',
      objectId: 'BULK',
      action: 'SET_WEEKLY_BUDGETS',
      oldValue: before.map((b) => ({ storeId: b.storeId, weekId: b.weekId, projectedSales: b.projectedSales, laborPct: b.laborPct, foodPct: b.foodPct })),
      newValue: clean,
    });

    // Tell each store's managers that budgets were set for their schedules.
    const byStore = new Map<string, typeof clean>();
    for (const r of clean) byStore.set(r.storeId, [...(byStore.get(r.storeId) || []), r]);
    const weeks = await this.prisma.dennysWeek.findMany({ where: { id: { in: clean.map((r) => r.weekId) } } });
    const stores = await this.prisma.store.findMany({ where: { id: { in: Array.from(byStore.keys()) } } });
    for (const [storeId, list] of byStore) {
      const labels = list.map((r) => weeks.find((w) => w.id === r.weekId)?.weekNo).filter(Boolean).sort((a, b) => a! - b!);
      const store = stores.find((s) => s.id === storeId);
      await this.notifications.notifyRoles(
        ['GM', 'MUM'] as any,
        storeId,
        {
          type: 'BUDGET_SET',
          title: `Labor & food budgets set for #${store?.storeNo}`,
          body: `${user.name} set projected sales, labor and food cost budgets for week${labels.length > 1 ? 's' : ''} ${labels.join(', ')}. Your schedule shows the labor budget.`,
          link: '/portal?tab=WORKFORCE',
        },
        { excludeUserId: user.id },
      );
    }
    return { saved: clean.length };
  }

  async remove(user: any, storeId: string, weekId: string) {
    this.auth.assertStoreAccess(user, storeId);
    const b = await this.prisma.weeklyBudget.findUnique({ where: { storeId_weekId: { storeId, weekId } } });
    if (!b) throw new NotFoundException('No budget is set for that week.');
    await this.prisma.weeklyBudget.delete({ where: { id: b.id } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'WEEKLY_BUDGET',
      objectId: b.id,
      action: 'DELETE_WEEKLY_BUDGET',
      oldValue: b,
    });
    return { deleted: true };
  }

  /**
   * Where a store's week stands against its labor budget. Used by the GM's
   * schedule screen and to decide whether the schedule may be published.
   */
  async laborStatus(storeId: string, weekId: string, scheduledLaborArg?: number) {
    const [budget, store] = await Promise.all([
      this.prisma.weeklyBudget.findUnique({ where: { storeId_weekId: { storeId, weekId } } }),
      this.prisma.store.findUnique({ where: { id: storeId }, select: { targetLaborPct: true, targetFoodPct: true } }),
    ]);
    const scheduledLabor = scheduledLaborArg ?? (await this.scheduledLabor(storeId, weekId));
    const approvals = await this.prisma.laborBudgetApproval.findMany({
      where: { storeId, weekId },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    const latestApproved = approvals.find((a) => a.status === 'APPROVED');
    const pending = approvals.find((a) => a.status === 'PENDING') || null;
    const laborBudget = budget?.laborBudget ?? null;
    const allowed = laborBudget === null ? null : Math.max(laborBudget, latestApproved?.approvedLimit ?? 0);
    const overBudget = laborBudget !== null && scheduledLabor > laborBudget + 0.004;
    const needsApproval = allowed !== null && scheduledLabor > allowed + 0.004;
    return {
      hasBudget: !!budget,
      budget: budget && {
        projectedSales: budget.projectedSales,
        laborPct: budget.laborPct,
        laborBudget: budget.laborBudget,
        foodPct: budget.foodPct,
        foodBudget: budget.foodBudget,
        notes: budget.notes,
        setByName: budget.setByName,
        updatedAt: budget.updatedAt,
      },
      targetLaborPct: store?.targetLaborPct ?? null,
      targetFoodPct: store?.targetFoodPct ?? null,
      scheduledLabor,
      scheduledLaborPct: budget ? round2((scheduledLabor / budget.projectedSales) * 100) : null,
      remaining: laborBudget === null ? null : round2(laborBudget - scheduledLabor),
      overBy: overBudget ? round2(scheduledLabor - (laborBudget as number)) : 0,
      approvedLimit: latestApproved?.approvedLimit ?? null,
      allowedLabor: allowed,
      needsApproval,
      pendingApproval: pending,
      lastDecision: approvals.find((a) => a.status === 'APPROVED' || a.status === 'REJECTED') || null,
    };
  }

  /** Budget plus actual results for one store's week (schedule screen and weekly recap). */
  async forWeek(user: any, storeId: string, weekId: string) {
    this.auth.assertStoreAccess(user, storeId);
    const status = await this.laborStatus(storeId, weekId);
    const recap = await this.prisma.weeklyRecap.findUnique({
      where: { storeId_weekId: { storeId, weekId } },
      include: { paidOuts: { include: { nature: true } }, paidIns: { include: { nature: true } }, cashDeposits: true },
    });
    const c: any = recap ? this.recap.computeRecapMetrics(recap).computed : null;
    return {
      ...status,
      actual: c
        ? {
            netSale: c.netSale,
            totalLabor: c.totalLabor,
            laborPct: c.laborPct,
            totalFoodCost: c.totalFoodCost,
            foodPct: c.foodPct,
          }
        : null,
    };
  }

  /** The GM asks the Owner / Director to allow more labor than the budget. */
  async requestApproval(user: any, storeId: string, weekId: string, reason: string) {
    this.auth.assertStoreAccess(user, storeId);
    if (!reason?.trim()) throw new BadRequestException('Explain why the schedule needs more labor than the budget.');
    const status = await this.laborStatus(storeId, weekId);
    if (!status.hasBudget) throw new BadRequestException('No labor budget is set for this week, so no approval is needed.');
    if (!status.needsApproval) throw new BadRequestException('The schedule is within the approved labor amount; no approval is needed.');
    const [store, week] = await Promise.all([
      this.prisma.store.findUnique({ where: { id: storeId } }),
      this.prisma.dennysWeek.findUnique({ where: { id: weekId } }),
    ]);
    // A new request replaces any request still waiting for this week.
    await this.prisma.laborBudgetApproval.updateMany({
      where: { storeId, weekId, status: 'PENDING' },
      data: { status: 'CANCELLED', decisionComment: 'Replaced by a newer request' },
    });
    const created = await this.prisma.laborBudgetApproval.create({
      data: {
        storeId,
        weekId,
        requestedById: user.id,
        requestedByName: user.name,
        scheduledLabor: status.scheduledLabor,
        laborBudget: status.budget!.laborBudget,
        overage: round2(status.scheduledLabor - status.budget!.laborBudget),
        reason: reason.trim(),
      },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'LABOR_BUDGET_APPROVAL',
      objectId: created.id,
      action: 'REQUEST_LABOR_OVER_BUDGET',
      newValue: created,
    });
    const approvers = await this.rbac.usersWithPermission('budget.approve', storeId);
    await this.notifications.notifyUsers(
      approvers.map((u) => u.id),
      {
        type: 'LABOR_OVER_BUDGET',
        title: `Labor over budget: #${store?.storeNo} ${week?.label.slice(0, 3)} needs approval`,
        body: `${user.name} scheduled $${created.scheduledLabor.toFixed(2)} of labor against a $${created.laborBudget.toFixed(2)} budget (+$${created.overage.toFixed(2)}). Reason: ${created.reason}`,
        link: '/portal?tab=APPROVALS',
        storeId,
      },
      { email: true, excludeUserId: user.id },
    );
    return this.forWeek(user, storeId, weekId);
  }

  /** Owner / Director approves (allowing labor up to the requested amount) or rejects. */
  async decide(user: any, id: string, dto: { decision: 'APPROVED' | 'REJECTED'; comment?: string }) {
    const req = await this.prisma.laborBudgetApproval.findUnique({
      where: { id },
      include: { store: true, week: true },
    });
    if (!req) throw new NotFoundException('Approval request not found.');
    this.auth.assertStoreAccess(user, req.storeId);
    if (req.status !== 'PENDING') throw new BadRequestException(`This request is already ${req.status.toLowerCase()}.`);
    if (req.requestedById === user.id) throw new ForbiddenException('No one approves their own request.');
    if (!['APPROVED', 'REJECTED'].includes(dto.decision)) throw new BadRequestException('Decision must be APPROVED or REJECTED.');
    if (dto.decision === 'REJECTED' && !dto.comment?.trim()) {
      throw new BadRequestException('Add a comment telling the manager what to change.');
    }
    const updated = await this.prisma.laborBudgetApproval.update({
      where: { id },
      data: {
        status: dto.decision,
        approvedLimit: dto.decision === 'APPROVED' ? req.scheduledLabor : null,
        decidedById: user.id,
        decidedByName: user.name,
        decidedAt: new Date(),
        decisionComment: dto.comment?.trim() || null,
      },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'LABOR_BUDGET_APPROVAL',
      objectId: id,
      action: `LABOR_OVER_BUDGET_${dto.decision}`,
      oldValue: { status: req.status },
      newValue: { status: updated.status, approvedLimit: updated.approvedLimit, comment: updated.decisionComment },
    });
    await this.notifications.notifyUsers(
      [req.requestedById],
      {
        type: 'LABOR_OVER_BUDGET_DECIDED',
        title: `Labor ${dto.decision === 'APPROVED' ? 'approved' : 'not approved'}: #${req.store.storeNo} ${req.week.label.slice(0, 3)}`,
        body:
          dto.decision === 'APPROVED'
            ? `${user.name} approved up to $${req.scheduledLabor.toFixed(2)} of labor. You can publish the schedule.`
            : `${user.name} did not approve the extra labor. ${dto.comment?.trim() || ''} Bring the schedule within $${req.laborBudget.toFixed(2)}.`,
        link: '/portal?tab=WORKFORCE',
        storeId: req.storeId,
      },
      { email: true },
    );
    return updated;
  }

  /** Pending over-budget requests the user can decide (for the Approvals queue). */
  async pendingFor(user: any, storeFilter: any) {
    if (!(await this.rbac.hasPermission(user, 'budget.approve'))) return [];
    return this.prisma.laborBudgetApproval.findMany({
      where: { ...storeFilter, status: 'PENDING' },
      include: {
        store: { select: { id: true, storeNo: true, city: true } },
        week: { select: { id: true, label: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
}
