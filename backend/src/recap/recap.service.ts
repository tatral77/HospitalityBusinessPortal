import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApprovalDecision, ApprovalLevel, RecapStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { ApprovalRulesService } from '../master-data/approval-rules.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RbacService } from '../rbac/rbac.service';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class RecapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly approvalRules: ApprovalRulesService,
    private readonly notifications: NotificationsService,
    private readonly rbac: RbacService,
  ) {}

  /** Approval level for a paid-out amount, from the configurable approval rules. */
  determineApprovalLevel(amount: number): Promise<ApprovalLevel> {
    return this.approvalRules.levelFor('PAID_OUT', amount);
  }

  computeRecapMetrics(recap: any) {
    const netSale = Number(recap.netSale || 0);
    const laborSystem = Number(recap.laborSystem || 0);
    const mclaneTotal = Number(recap.mclaneTotal || 0);
    const mclaneFood = Number(recap.mclaneFood || 0);
    const produce = Number(recap.produce || 0);

    // Voided paid outs / paid ins stay on record for the audit trail but never count.
    const paidOuts = (recap.paidOuts || []).filter((p: any) => !p.voidedAt);
    const paidIns = (recap.paidIns || []).filter((p: any) => !p.voidedAt);
    const cashDeposits = recap.cashDeposits || [];

    let cashPaidLabor = 0;
    let cashPaidOutFood = 0;
    let otherPaidOuts = 0;
    let totalPaidOuts = 0;
    const paidOutsByNature: Record<string, number> = {};

    for (const po of paidOuts) {
      const amt = Number(po.amount || 0);
      totalPaidOuts = round2(totalPaidOuts + amt);
      const natureCode = po.nature?.code || 'OTHER';
      const natureName = po.nature?.name || 'Other';
      paidOutsByNature[natureName] = round2((paidOutsByNature[natureName] || 0) + amt);

      if (natureCode === 'CASH_PAID_LABOR' || po.nature?.affectsLabor) {
        cashPaidLabor = round2(cashPaidLabor + amt);
      } else if (natureCode === 'FOOD_PAID_OUT' || po.nature?.affectsFoodCost) {
        cashPaidOutFood = round2(cashPaidOutFood + amt);
      } else {
        otherPaidOuts = round2(otherPaidOuts + amt);
      }
    }

    let lessMclanePaidIn = 0;
    let totalPaidIns = 0;
    for (const pi of paidIns) {
      const amt = Number(pi.amount || 0);
      totalPaidIns = round2(totalPaidIns + amt);
      if (pi.nature?.code === 'MCLANE_PAID_IN' || pi.nature?.affectsFoodCost) {
        lessMclanePaidIn = round2(lessMclanePaidIn + amt);
      }
    }

    const totalLabor = round2(laborSystem + cashPaidLabor);
    const laborPct = netSale > 0 ? round2((totalLabor / netSale) * 100) : 0;

    const mclaneNonFood = round2(Math.max(0, mclaneTotal - mclaneFood));
    // FR-1.06 & 13.3: Weekly Food Cost = McLane Food + Produce + Cash Paid Out (Food) - McLane Paid In
    const totalFoodCost = round2(mclaneFood + produce + cashPaidOutFood - lessMclanePaidIn);
    const foodPct = netSale > 0 ? round2((totalFoodCost / netSale) * 100) : 0;
    const nonFoodPct = netSale > 0 ? round2((mclaneNonFood / netSale) * 100) : 0;
    const totalFoodAndNonFoodPct = round2(foodPct + nonFoodPct);

    const totalOperatingCost = round2(totalLabor + totalFoodCost + mclaneNonFood + otherPaidOuts);
    const operatingCostPct = netSale > 0 ? round2((totalOperatingCost / netSale) * 100) : 0;

    let totalDepositDue = 0;
    let totalDepositMade = 0;
    let totalOverShort = 0;
    for (const cd of cashDeposits) {
      totalDepositDue = round2(totalDepositDue + Number(cd.depositDue || 0));
      totalDepositMade = round2(totalDepositMade + Number(cd.depositMade || 0));
      totalOverShort = round2(totalOverShort + Number(cd.overShort || 0));
    }

    return {
      ...recap,
      computed: {
        netSale: round2(netSale),
        laborSystem: round2(laborSystem),
        cashPaidLabor,
        totalLabor,
        laborPct,
        mclaneTotal: round2(mclaneTotal),
        mclaneFood: round2(mclaneFood),
        mclaneNonFood,
        produce: round2(produce),
        cashPaidOutFood,
        lessMclanePaidIn,
        totalFoodCost,
        foodPct,
        nonFoodPct,
        totalFoodAndNonFoodPct,
        otherPaidOuts,
        totalPaidOuts,
        totalPaidIns,
        totalOperatingCost,
        operatingCostPct,
        totalDepositDue,
        totalDepositMade,
        totalOverShort,
        paidOutsByNature,
      },
    };
  }

  async getOrCreateRecap(user: any, storeId: string, weekId: string) {
    this.auth.assertStoreAccess(user, storeId);

    let recap = await this.prisma.weeklyRecap.findUnique({
      where: { storeId_weekId: { storeId, weekId } },
      include: {
        store: { include: { entity: true } },
        week: true,
        submittedBy: { select: { id: true, name: true, email: true } },
        reviewedBy: { select: { id: true, name: true, email: true } },
        lockedBy: { select: { id: true, name: true, email: true } },
        paidOuts: {
          include: {
            nature: true,
            createdBy: { select: { id: true, name: true, primaryRole: true } },
            approvedBy: { select: { id: true, name: true, primaryRole: true } },
            voidedBy: { select: { id: true, name: true } },
          },
          orderBy: { date: 'asc' },
        },
        paidIns: {
          include: {
            nature: true,
            createdBy: { select: { id: true, name: true } },
            voidedBy: { select: { id: true, name: true } },
          },
          orderBy: { date: 'asc' },
        },
        cashDeposits: {
          include: {
            createdBy: { select: { id: true, name: true } },
          },
          orderBy: { date: 'asc' },
        },
      },
    });

    if (!recap) {
      recap = await this.prisma.weeklyRecap.create({
        data: {
          storeId,
          weekId,
          status: RecapStatus.DRAFT,
        },
        include: {
          store: { include: { entity: true } },
          week: true,
          submittedBy: { select: { id: true, name: true, email: true } },
          reviewedBy: { select: { id: true, name: true, email: true } },
          lockedBy: { select: { id: true, name: true, email: true } },
          paidOuts: {
            include: {
              nature: true,
              createdBy: { select: { id: true, name: true, primaryRole: true } },
              approvedBy: { select: { id: true, name: true, primaryRole: true } },
              voidedBy: { select: { id: true, name: true } },
            },
            orderBy: { date: 'asc' },
          },
          paidIns: {
            include: {
              nature: true,
              createdBy: { select: { id: true, name: true } },
              voidedBy: { select: { id: true, name: true } },
            },
            orderBy: { date: 'asc' },
          },
          cashDeposits: {
            include: {
              createdBy: { select: { id: true, name: true } },
            },
            orderBy: { date: 'asc' },
          },
        },
      });
    }

    return this.computeRecapMetrics(recap);
  }

  private assertRecapEditable(recap: any) {
    if (recap.status === RecapStatus.LOCKED) {
      throw new ForbiddenException(
        'This week is LOCKED. Only the Director of Operations or Owner can reopen a locked week with a reason.',
      );
    }
  }

  async updateRecapInputs(
    user: any,
    storeId: string,
    weekId: string,
    dto: {
      netSale?: number;
      laborSystem?: number;
      mclaneTotal?: number;
      mclaneFood?: number;
      produce?: number;
      notes?: string;
    },
  ) {
    if (user.primaryRole === Role.VIEWER || user.primaryRole === Role.ACCOUNTANT) {
      throw new ForbiddenException('Your role has read-only access to operations recaps.');
    }
    this.auth.assertStoreAccess(user, storeId);

    const existing = await this.getOrCreateRecap(user, storeId, weekId);
    this.assertRecapEditable(existing);

    const mclaneTotal = dto.mclaneTotal !== undefined ? Number(dto.mclaneTotal) : existing.mclaneTotal;
    const mclaneFood = dto.mclaneFood !== undefined ? Number(dto.mclaneFood) : existing.mclaneFood;
    if (mclaneFood > mclaneTotal) {
      throw new BadRequestException('McLane Food cannot exceed McLane Total Order.');
    }

    await this.prisma.weeklyRecap.update({
      where: { id: existing.id },
      data: {
        netSale: dto.netSale !== undefined ? Number(dto.netSale) : existing.netSale,
        laborSystem: dto.laborSystem !== undefined ? Number(dto.laborSystem) : existing.laborSystem,
        mclaneTotal,
        mclaneFood,
        produce: dto.produce !== undefined ? Number(dto.produce) : existing.produce,
        notes: dto.notes !== undefined ? dto.notes : existing.notes,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'WEEKLY_RECAP',
      objectId: existing.id,
      action: 'UPDATE_INPUTS',
      oldValue: {
        netSale: existing.netSale,
        laborSystem: existing.laborSystem,
        mclaneTotal: existing.mclaneTotal,
        mclaneFood: existing.mclaneFood,
        produce: existing.produce,
      },
      newValue: dto,
    });

    return this.getOrCreateRecap(user, storeId, weekId);
  }

  async addPaidOut(
    user: any,
    storeId: string,
    weekId: string,
    dto: {
      date: string;
      timeOfDay?: string;
      amount: number;
      natureId: string;
      description: string;
      employeeName?: string;
      receiptFileName?: string;
      receiptDataUrl?: string;
      entryType?: string;
    },
  ) {
    if (user.primaryRole === Role.VIEWER || user.primaryRole === Role.ACCOUNTANT) {
      throw new ForbiddenException('Your role cannot create operational paid outs.');
    }
    this.auth.assertStoreAccess(user, storeId);

    const recap = await this.getOrCreateRecap(user, storeId, weekId);
    this.assertRecapEditable(recap);

    const poDate = new Date(dto.date);
    const weekStart = new Date(recap.week.startsAt);
    const weekEnd = new Date(recap.week.endsAt);

    // Allow dates falling on the calendar days of weekStart..weekEnd
    const weekStartDay = new Date(weekStart.toISOString().slice(0, 10) + 'T00:00:00.000Z');
    const weekEndDay = new Date(weekEnd.toISOString().slice(0, 10) + 'T23:59:59.999Z');
    const weekEndDayStr = weekEnd.toISOString().slice(0, 10);

    if (isNaN(poDate.getTime()) || poDate < weekStartDay || poDate > weekEndDay) {
      throw new BadRequestException(
        `Paid-out date (${dto.date}) must fall inside the selected Denny's week (${recap.week.startsAt.toISOString().slice(0, 10)} to ${recap.week.endsAt.toISOString().slice(0, 10)}).`,
      );
    }

    // The week closes 7:00 AM on its last calendar day, so an entry dated that
    // day is ambiguous between this week and next — require a time and reject
    // anything after 7:00 AM.
    if (poDate.toISOString().slice(0, 10) === weekEndDayStr) {
      if (!dto.timeOfDay) {
        throw new BadRequestException('Enter the time of the paid out — the week closes at 7:00 AM that day.');
      }
      if (dto.timeOfDay > '07:00') {
        throw new BadRequestException('Paid out was done after 7:am so this paidout belongs to next week');
      }
    }

    const nature = await this.prisma.paidOutNature.findUnique({ where: { id: dto.natureId } });
    if (!nature) {
      throw new NotFoundException('Paid-out nature not found.');
    }

    // FR-1.07: Employee required when nature is Advance Pay
    if ((nature.requiresEmp || nature.code === 'ADVANCE_PAY') && !dto.employeeName?.trim()) {
      throw new BadRequestException('Employee name is required when Paid-Out nature is Advance Pay.');
    }

    const amount = round2(Number(dto.amount));
    if (amount <= 0) {
      throw new BadRequestException('Paid-out amount must be greater than $0.00.');
    }

    const requiredLevel = await this.determineApprovalLevel(amount);
    const limits = await this.approvalRules.limits('PAID_OUT');

    // FR-1.11, FR-1.23, FR-1.24:
    // - Up to $100: GM (or higher) can approve; if Shift Manager enters it, status is PENDING until GM approves.
    // - $100.01 - $1,000: Routed to Director of Operations (GM entry stays PENDING).
    // - > $1,000: Routed to Owner.
    let approvalStatus: ApprovalDecision = ApprovalDecision.PENDING;
    let approvedById: string | null = null;
    let approvedAt: Date | null = null;
    let approvalComment: string | null = null;

    if (user.primaryRole === Role.OWNER) {
      approvalStatus = ApprovalDecision.APPROVED;
      approvedById = user.id;
      approvedAt = new Date();
      approvalComment = 'Owner-approved at entry ';
    } else if (user.primaryRole === Role.DIR_OPS && amount <= limits.DIR_OPS) {
      approvalStatus = ApprovalDecision.APPROVED;
      approvedById = user.id;
      approvedAt = new Date();
      approvalComment = `Approved within Director of Operations limit ($${limits.DIR_OPS.toLocaleString('en-US')})`;
    } else if ((user.primaryRole === Role.GM || user.primaryRole === Role.MUM) && amount <= limits.GM) {
      approvalStatus = ApprovalDecision.APPROVED;
      approvedById = user.id;
      approvedAt = new Date();
      approvalComment = `Approved within GM limit ($${limits.GM.toLocaleString('en-US')})`;
    }

    const created = await this.prisma.paidOut.create({
      data: {
        storeId,
        weekId,
        recapId: recap.id,
        date: poDate,
        amount,
        natureId: dto.natureId,
        description: dto.description.trim(),
        employeeName: dto.employeeName?.trim() || null,
        receiptFileName: dto.receiptFileName || null,
        receiptDataUrl: dto.receiptDataUrl || null,
        entryType: dto.entryType || 'MANUAL',
        approvalRequiredLevel: requiredLevel,
        approvalStatus,
        approvedById,
        approvedAt,
        approvalComment,
        createdById: user.id,
      },
      include: { nature: true },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_OUT',
      objectId: created.id,
      action: 'CREATE_PAID_OUT',
      newValue: {
        amount: created.amount,
        nature: created.nature.name,
        date: created.date,
        approvalRequiredLevel: created.approvalRequiredLevel,
        approvalStatus: created.approvalStatus,
      },
    });

    if (created.approvalStatus === ApprovalDecision.PENDING) {
      await this.notifications.notifyApprovers(
        created.approvalRequiredLevel,
        storeId,
        {
          type: 'PAID_OUT_PENDING',
          title: `Paid out $${created.amount.toFixed(2)} needs approval`,
          body: `${user.name} recorded a ${created.nature.name} paid out of $${created.amount.toFixed(2)} at ${recap.store?.storeNo ? '#' + recap.store.storeNo : 'a store'}: "${created.description}". Required level: ${created.approvalRequiredLevel}.`,
          link: '/portal?tab=APPROVALS',
        },
        user.id,
      );
    }

    return this.getOrCreateRecap(user, storeId, weekId);
  }

  async decidePaidOutApproval(
    user: any,
    paidOutId: string,
    dto: { decision: 'APPROVED' | 'REJECTED'; comment?: string },
  ) {
    const po = await this.prisma.paidOut.findUnique({
      where: { id: paidOutId },
      include: { nature: true, recap: true },
    });
    if (!po) throw new NotFoundException('Paid-out record not found.');
    this.auth.assertStoreAccess(user, po.storeId);
    if (po.voidedAt) throw new BadRequestException('This paid out has been voided.');
    this.assertRecapEditable(po.recap);
    const limits = await this.approvalRules.limits('PAID_OUT');

    // FR-1.24: Self-approval check (except Owner, or GM within $100 if not restricted)
    if (po.createdById === user.id && user.primaryRole !== Role.OWNER) {
      if (po.amount > limits.GM || user.primaryRole === Role.SHIFT_MGR) {
        throw new ForbiddenException(
          'You cannot approve your own request above your limit; it must be approved by the next level up.',
        );
      }
    }

    // Check role limit plus Out-of-Office delegation 
    const effectiveRole = await this.getEffectiveApproverRole(user);

    if (po.approvalRequiredLevel === ApprovalLevel.OWNER && effectiveRole !== Role.OWNER) {
      throw new ForbiddenException(
        `Paid out of $${po.amount.toFixed(2)} exceeds the Director limit ($${limits.DIR_OPS.toLocaleString('en-US')}) and requires Owner approval.`,
      );
    }

    if (
      po.approvalRequiredLevel === ApprovalLevel.DIR_OPS &&
      effectiveRole !== Role.DIR_OPS &&
      effectiveRole !== Role.OWNER
    ) {
      throw new ForbiddenException(
        `Paid out of $${po.amount.toFixed(2)} exceeds the GM limit ($${limits.GM.toLocaleString('en-US')}) and requires Director of Operations or Owner approval.`,
      );
    }

    if (
      po.approvalRequiredLevel === ApprovalLevel.GM &&
      !([Role.GM, Role.MUM, Role.DIR_OPS, Role.OWNER] as Role[]).includes(effectiveRole)
    ) {
      throw new ForbiddenException('Shift Managers cannot approve paid outs; requires GM or higher.');
    }

    const decision =
      dto.decision === 'APPROVED' ? ApprovalDecision.APPROVED : ApprovalDecision.REJECTED;

    const updated = await this.prisma.paidOut.update({
      where: { id: paidOutId },
      data: {
        approvalStatus: decision,
        approvedById: user.id,
        approvedAt: new Date(),
        approvalComment:
          dto.comment ||
          (po.createdById === user.id && user.primaryRole === Role.OWNER
            ? 'Owner self-approved'
            : `Decided by ${user.name} (${user.primaryRole})`),
      },
    });

    await this.prisma.approval.create({
      data: {
        objectType: 'PAID_OUT',
        objectId: paidOutId,
        amount: po.amount,
        levelRequired: po.approvalRequiredLevel,
        decidedById: user.id,
        decision,
        comment: updated.approvalComment,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_OUT',
      objectId: paidOutId,
      action: `APPROVAL_${decision}`,
      oldValue: { approvalStatus: po.approvalStatus },
      newValue: { approvalStatus: decision, comment: updated.approvalComment },
    });

    await this.notifications.notifyUsers(
      [po.createdById],
      {
        type: 'PAID_OUT_DECIDED',
        title: `Paid out $${po.amount.toFixed(2)} ${decision.toLowerCase()}`,
        body: `${user.name} ${decision.toLowerCase()} your ${po.nature.name} paid out of $${po.amount.toFixed(2)} ("${po.description}").${updated.approvalComment ? ' Comment: ' + updated.approvalComment : ''}`,
        link: '/portal?tab=RECAP',
        storeId: po.storeId,
      },
      { excludeUserId: user.id },
    );

    return this.getOrCreateRecap(user, po.storeId, po.weekId);
  }

  async deletePaidOut(user: any, paidOutId: string) {
    const po = await this.prisma.paidOut.findUnique({
      where: { id: paidOutId },
      include: { recap: true },
    });
    if (!po) throw new NotFoundException('Paid-out not found.');
    this.auth.assertStoreAccess(user, po.storeId);
    this.assertRecapEditable(po.recap);

    await this.prisma.paidOut.delete({ where: { id: paidOutId } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_OUT',
      objectId: paidOutId,
      action: 'DELETE_PAID_OUT',
      oldValue: po,
    });

    return this.getOrCreateRecap(user, po.storeId, po.weekId);
  }

  async addPaidIn(
    user: any,
    storeId: string,
    weekId: string,
    dto: {
      date: string;
      timeOfDay?: string;
      amount: number;
      natureId: string;
      description: string;
      notes?: string;
    },
  ) {
    this.auth.assertStoreAccess(user, storeId);
    const recap = await this.getOrCreateRecap(user, storeId, weekId);
    this.assertRecapEditable(recap);

    const piDate = new Date(dto.date);
    const weekStartDay = new Date(recap.week.startsAt.toISOString().slice(0, 10) + 'T00:00:00.000Z');
    const weekEndDay = new Date(recap.week.endsAt.toISOString().slice(0, 10) + 'T23:59:59.999Z');
    const weekEndDayStr = recap.week.endsAt.toISOString().slice(0, 10);

    if (isNaN(piDate.getTime()) || piDate < weekStartDay || piDate > weekEndDay) {
      throw new BadRequestException(
        `Paid-in date (${dto.date}) must fall inside the selected Denny's week.`,
      );
    }

    // The week closes 7:00 AM on its last calendar day, so an entry dated that
    // day is ambiguous between this week and next — require a time and reject
    // anything after 7:00 AM.
    if (piDate.toISOString().slice(0, 10) === weekEndDayStr) {
      if (!dto.timeOfDay) {
        throw new BadRequestException('Enter the time of the paid in — the week closes at 7:00 AM that day.');
      }
      if (dto.timeOfDay > '07:00') {
        throw new BadRequestException('Paid in was done after 7:am so this paid in belongs to next week');
      }
    }

    const amount = round2(Number(dto.amount));
    if (amount <= 0) {
      throw new BadRequestException('Paid-in amount must be greater than $0.00.');
    }

    const created = await this.prisma.paidIn.create({
      data: {
        storeId,
        weekId,
        recapId: recap.id,
        date: piDate,
        amount,
        natureId: dto.natureId,
        description: dto.description.trim(),
        notes: dto.notes?.trim() || null,
        createdById: user.id,
      },
      include: { nature: true },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_IN',
      objectId: created.id,
      action: 'CREATE_PAID_IN',
      newValue: created,
    });

    return this.getOrCreateRecap(user, storeId, weekId);
  }

  async deletePaidIn(user: any, paidInId: string) {
    const pi = await this.prisma.paidIn.findUnique({
      where: { id: paidInId },
      include: { recap: true },
    });
    if (!pi) throw new NotFoundException('Paid-in not found.');
    this.auth.assertStoreAccess(user, pi.storeId);
    this.assertRecapEditable(pi.recap);

    await this.prisma.paidIn.delete({ where: { id: paidInId } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_IN',
      objectId: paidInId,
      action: 'DELETE_PAID_IN',
      oldValue: pi,
    });

    return this.getOrCreateRecap(user, pi.storeId, pi.weekId);
  }

  async addCashDeposit(
    user: any,
    storeId: string,
    weekId: string,
    dto: {
      date: string;
      depositDue: number;
      depositMade: number;
      comment?: string;
    },
  ) {
    this.auth.assertStoreAccess(user, storeId);
    const recap = await this.getOrCreateRecap(user, storeId, weekId);
    this.assertRecapEditable(recap);

    const depositDue = round2(Number(dto.depositDue));
    const depositMade = round2(Number(dto.depositMade));
    const overShort = round2(depositMade - depositDue);

    // FR-1.10: Comment required when short
    if (overShort < 0 && !dto.comment?.trim()) {
      throw new BadRequestException(
        `Cash deposit is short by $${Math.abs(overShort).toFixed(2)}. A comment explaining the shortage is required.`,
      );
    }

    const created = await this.prisma.cashDeposit.create({
      data: {
        storeId,
        weekId,
        recapId: recap.id,
        date: new Date(dto.date),
        depositDue,
        depositMade,
        overShort,
        comment: dto.comment?.trim() || null,
        createdById: user.id,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'CASH_DEPOSIT',
      objectId: created.id,
      action: 'CREATE_CASH_DEPOSIT',
      newValue: created,
    });

    return this.getOrCreateRecap(user, storeId, weekId);
  }

  async deleteCashDeposit(user: any, depositId: string) {
    const cd = await this.prisma.cashDeposit.findUnique({
      where: { id: depositId },
      include: { recap: true },
    });
    if (!cd) throw new NotFoundException('Cash deposit not found.');
    this.auth.assertStoreAccess(user, cd.storeId);
    this.assertRecapEditable(cd.recap);

    await this.prisma.cashDeposit.delete({ where: { id: depositId } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'CASH_DEPOSIT',
      objectId: depositId,
      action: 'DELETE_CASH_DEPOSIT',
      oldValue: cd,
    });

    return this.getOrCreateRecap(user, cd.storeId, cd.weekId);
  }

  /**
   * Edit a paid out that is still pending (or rejected). Changing the amount
   * re-evaluates the approval level and resets the approval.
   */
  async updatePaidOut(
    user: any,
    paidOutId: string,
    dto: { date?: string; amount?: number; natureId?: string; description?: string; employeeName?: string },
  ) {
    const po = await this.prisma.paidOut.findUnique({
      where: { id: paidOutId },
      include: { recap: true, week: true, nature: true },
    });
    if (!po) throw new NotFoundException('Paid-out not found.');
    this.auth.assertStoreAccess(user, po.storeId);
    this.assertRecapEditable(po.recap);
    if (po.voidedAt) throw new BadRequestException('A voided paid out cannot be edited.');
    if (po.approvalStatus === ApprovalDecision.APPROVED) {
      throw new BadRequestException('Approved paid outs cannot be edited. Void it and record a new one instead.');
    }
    if (po.createdById !== user.id && !(await this.rbac.hasPermission(user, 'paidout.approve'))) {
      throw new ForbiddenException('Only the person who recorded this paid out, or an approver, can edit it.');
    }

    const data: any = {};
    if (dto.date !== undefined) {
      const d = new Date(dto.date);
      const start = new Date(po.week.startsAt.toISOString().slice(0, 10) + 'T00:00:00.000Z');
      const end = new Date(po.week.endsAt.toISOString().slice(0, 10) + 'T23:59:59.999Z');
      if (isNaN(d.getTime()) || d < start || d > end) {
        throw new BadRequestException('Paid-out date must fall inside the same Denny\'s week.');
      }
      data.date = d;
    }
    if (dto.natureId !== undefined) {
      const nature = await this.prisma.paidOutNature.findUnique({ where: { id: dto.natureId } });
      if (!nature) throw new NotFoundException('Paid-out nature not found.');
      data.natureId = nature.id;
    }
    if (dto.description !== undefined) {
      if (!dto.description.trim()) throw new BadRequestException('Description is required.');
      data.description = dto.description.trim();
    }
    if (dto.employeeName !== undefined) data.employeeName = dto.employeeName.trim() || null;
    if (dto.amount !== undefined) {
      const amount = round2(Number(dto.amount));
      if (!(amount > 0)) throw new BadRequestException('Paid-out amount must be greater than $0.00.');
      data.amount = amount;
      data.approvalRequiredLevel = await this.determineApprovalLevel(amount);
    }
    if (Object.keys(data).length === 0) return this.getOrCreateRecap(user, po.storeId, po.weekId);
    data.approvalStatus = ApprovalDecision.PENDING;
    data.approvedById = null;
    data.approvedAt = null;
    data.approvalComment = null;

    const updated = await this.prisma.paidOut.update({ where: { id: paidOutId }, data, include: { nature: true } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_OUT',
      objectId: paidOutId,
      action: 'UPDATE_PAID_OUT',
      oldValue: { amount: po.amount, date: po.date, natureId: po.natureId, description: po.description, approvalStatus: po.approvalStatus },
      newValue: { ...dto, approvalRequiredLevel: updated.approvalRequiredLevel, approvalStatus: updated.approvalStatus },
    });
    await this.notifications.notifyApprovers(
      updated.approvalRequiredLevel,
      po.storeId,
      {
        type: 'PAID_OUT_PENDING',
        title: `Edited paid out $${updated.amount.toFixed(2)} needs approval`,
        body: `${user.name} edited a ${updated.nature.name} paid out ("${updated.description}"); it needs approval again.`,
        link: '/portal?tab=APPROVALS',
      },
      user.id,
    );
    return this.getOrCreateRecap(user, po.storeId, po.weekId);
  }

  /** Void a paid out: it stays on record (with who/why) but no longer counts in any total. */
  async voidPaidOut(user: any, paidOutId: string, dto: { reason: string }) {
    const po = await this.prisma.paidOut.findUnique({ where: { id: paidOutId }, include: { recap: true } });
    if (!po) throw new NotFoundException('Paid-out not found.');
    this.auth.assertStoreAccess(user, po.storeId);
    this.assertRecapEditable(po.recap);
    if (po.voidedAt) throw new BadRequestException('This paid out is already void.');
    const canVoid =
      (await this.rbac.hasPermission(user, 'paidout.void')) ||
      (po.createdById === user.id && po.approvalStatus !== ApprovalDecision.APPROVED);
    if (!canVoid) {
      throw new ForbiddenException('Voiding an approved paid out requires the "Void paid outs" permission.');
    }
    if (!dto?.reason?.trim()) throw new BadRequestException('A reason is required to void a paid out.');

    await this.prisma.paidOut.update({
      where: { id: paidOutId },
      data: { voidedAt: new Date(), voidedById: user.id, voidReason: dto.reason.trim() },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_OUT',
      objectId: paidOutId,
      action: 'VOID_PAID_OUT',
      oldValue: { amount: po.amount, approvalStatus: po.approvalStatus },
      newValue: { voidReason: dto.reason.trim() },
    });
    return this.getOrCreateRecap(user, po.storeId, po.weekId);
  }

  async updatePaidIn(
    user: any,
    paidInId: string,
    dto: { date?: string; amount?: number; natureId?: string; description?: string; notes?: string },
  ) {
    const pi = await this.prisma.paidIn.findUnique({ where: { id: paidInId }, include: { recap: true, week: true } });
    if (!pi) throw new NotFoundException('Paid-in not found.');
    this.auth.assertStoreAccess(user, pi.storeId);
    this.assertRecapEditable(pi.recap);
    if (pi.voidedAt) throw new BadRequestException('A voided paid in cannot be edited.');
    if (pi.createdById !== user.id && !(await this.rbac.hasPermission(user, 'paidin.void'))) {
      throw new ForbiddenException('Only the person who recorded this paid in, or a manager, can edit it.');
    }
    const data: any = {};
    if (dto.date !== undefined) {
      const d = new Date(dto.date);
      const start = new Date(pi.week.startsAt.toISOString().slice(0, 10) + 'T00:00:00.000Z');
      const end = new Date(pi.week.endsAt.toISOString().slice(0, 10) + 'T23:59:59.999Z');
      if (isNaN(d.getTime()) || d < start || d > end) {
        throw new BadRequestException('Paid-in date must fall inside the same Denny\'s week.');
      }
      data.date = d;
    }
    if (dto.amount !== undefined) {
      const amount = round2(Number(dto.amount));
      if (!(amount > 0)) throw new BadRequestException('Paid-in amount must be greater than $0.00.');
      data.amount = amount;
    }
    if (dto.natureId !== undefined) {
      const nature = await this.prisma.paidInNature.findUnique({ where: { id: dto.natureId } });
      if (!nature) throw new NotFoundException('Paid-in nature not found.');
      data.natureId = nature.id;
    }
    if (dto.description !== undefined) {
      if (!dto.description.trim()) throw new BadRequestException('Description is required.');
      data.description = dto.description.trim();
    }
    if (dto.notes !== undefined) data.notes = dto.notes.trim() || null;
    await this.prisma.paidIn.update({ where: { id: paidInId }, data });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_IN',
      objectId: paidInId,
      action: 'UPDATE_PAID_IN',
      oldValue: { amount: pi.amount, date: pi.date, natureId: pi.natureId, description: pi.description },
      newValue: dto,
    });
    return this.getOrCreateRecap(user, pi.storeId, pi.weekId);
  }

  async voidPaidIn(user: any, paidInId: string, dto: { reason: string }) {
    const pi = await this.prisma.paidIn.findUnique({ where: { id: paidInId }, include: { recap: true } });
    if (!pi) throw new NotFoundException('Paid-in not found.');
    this.auth.assertStoreAccess(user, pi.storeId);
    this.assertRecapEditable(pi.recap);
    if (pi.voidedAt) throw new BadRequestException('This paid in is already void.');
    if (pi.createdById !== user.id && !(await this.rbac.hasPermission(user, 'paidin.void'))) {
      throw new ForbiddenException('Voiding a paid in requires the "Edit and void paid ins" permission.');
    }
    if (!dto?.reason?.trim()) throw new BadRequestException('A reason is required to void a paid in.');
    await this.prisma.paidIn.update({
      where: { id: paidInId },
      data: { voidedAt: new Date(), voidedById: user.id, voidReason: dto.reason.trim() },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAID_IN',
      objectId: paidInId,
      action: 'VOID_PAID_IN',
      oldValue: { amount: pi.amount },
      newValue: { voidReason: dto.reason.trim() },
    });
    return this.getOrCreateRecap(user, pi.storeId, pi.weekId);
  }

  // FR-1.12: Week status: Draft -> Submitted (by GM) -> Reviewed (by Director of Operations) -> Locked
  // Locked weeks can be reopened only by Director of Operations or Owner, with a reason.
  async transitionStatus(
    user: any,
    storeId: string,
    weekId: string,
    dto: { action: 'SUBMIT' | 'REVIEW' | 'LOCK' | 'REOPEN'; reason?: string },
  ) {
    this.auth.assertStoreAccess(user, storeId);
    const recap = await this.getOrCreateRecap(user, storeId, weekId);
    const oldStatus = recap.status;

    if (dto.action === 'SUBMIT') {
      if (recap.status === RecapStatus.LOCKED) {
        throw new ForbiddenException('Week is locked.');
      }
      await this.prisma.weeklyRecap.update({
        where: { id: recap.id },
        data: {
          status: RecapStatus.SUBMITTED,
          submittedById: user.id,
          submittedAt: new Date(),
        },
      });
    } else if (dto.action === 'REVIEW') {
      if (user.primaryRole !== Role.DIR_OPS && user.primaryRole !== Role.OWNER && user.primaryRole !== Role.MUM) {
        throw new ForbiddenException('Only Director of Operations, Owner, or MUM can mark a week as Reviewed.');
      }
      await this.prisma.weeklyRecap.update({
        where: { id: recap.id },
        data: {
          status: RecapStatus.REVIEWED,
          reviewedById: user.id,
          reviewedAt: new Date(),
        },
      });
    } else if (dto.action === 'LOCK') {
      if (user.primaryRole !== Role.DIR_OPS && user.primaryRole !== Role.OWNER) {
        throw new ForbiddenException('Only Director of Operations or Owner can lock a week.');
      }
      const unapproved = (recap.paidOuts || []).filter(
        (p: any) => p.approvalStatus === 'PENDING' && !p.voidedAt,
      );
      if (unapproved.length > 0) {
        throw new BadRequestException(
          `Cannot lock week while ${unapproved.length} paid-out(s) are still pending approval.`,
        );
      }
      await this.prisma.weeklyRecap.update({
        where: { id: recap.id },
        data: {
          status: RecapStatus.LOCKED,
          lockedById: user.id,
          lockedAt: new Date(),
        },
      });
    } else if (dto.action === 'REOPEN') {
      if (user.primaryRole !== Role.DIR_OPS && user.primaryRole !== Role.OWNER) {
        throw new ForbiddenException(
          'Only Director of Operations or Owner can reopen a locked week.',
        );
      }
      if (!dto.reason?.trim()) {
        throw new BadRequestException('A reason is required to reopen a locked week.');
      }
      await this.prisma.weeklyRecap.update({
        where: { id: recap.id },
        data: {
          status: RecapStatus.DRAFT,
          reopenReason: dto.reason.trim(),
        },
      });
    }

    if (dto.action === 'SUBMIT') {
      await this.notifications.notifyRoles(
        [Role.DIR_OPS, Role.MUM],
        storeId,
        {
          type: 'RECAP_SUBMITTED',
          title: `Week submitted: #${recap.store?.storeNo} ${recap.week?.label || ''}`.trim(),
          body: `${user.name} submitted the weekly recap for #${recap.store?.storeNo} (${recap.week?.label}). Net sale $${Number(recap.netSale || 0).toFixed(2)}.`,
          link: '/portal?tab=RECAP',
        },
        { excludeUserId: user.id },
      );
    } else if (dto.action === 'REOPEN' && recap.submittedById) {
      await this.notifications.notifyUsers(
        [recap.submittedById],
        {
          type: 'RECAP_REOPENED',
          title: `Week reopened: #${recap.store?.storeNo} ${recap.week?.label || ''}`.trim(),
          body: `${user.name} reopened the week. Reason: ${dto.reason}`,
          link: '/portal?tab=RECAP',
          storeId,
        },
        { excludeUserId: user.id },
      );
    }

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'WEEKLY_RECAP',
      objectId: recap.id,
      action: `STATUS_${dto.action}`,
      oldValue: { status: oldStatus },
      newValue: { action: dto.action, reason: dto.reason },
    });

    return this.getOrCreateRecap(user, storeId, weekId);
  }

  // FR-1.13: Summary view per store: all 52 weeks with sales, labor, food cost and paid-out totals by nature
  async getStoreYearlySummary(user: any, storeId: string, year = 2026) {
    this.auth.assertStoreAccess(user, storeId);
    const weeks = await this.prisma.dennysWeek.findMany({
      where: { year },
      orderBy: { weekNo: 'asc' },
    });

    const recaps = await this.prisma.weeklyRecap.findMany({
      where: {
        storeId,
        week: { year },
      },
      include: {
        week: true,
        paidOuts: { include: { nature: true } },
        paidIns: { include: { nature: true } },
        cashDeposits: true,
      },
    });

    const recapByWeekId = new Map(recaps.map((r) => [r.weekId, this.computeRecapMetrics(r)]));

    const rows = weeks.map((w) => {
      const r = recapByWeekId.get(w.id);
      return {
        week: w,
        status: r?.status || 'DRAFT',
        hasData: !!r && (r.netSale > 0 || r.paidOuts.length > 0),
        computed: r?.computed || {
          netSale: 0,
          laborSystem: 0,
          cashPaidLabor: 0,
          totalLabor: 0,
          laborPct: 0,
          mclaneTotal: 0,
          mclaneFood: 0,
          mclaneNonFood: 0,
          produce: 0,
          cashPaidOutFood: 0,
          lessMclanePaidIn: 0,
          totalFoodCost: 0,
          foodPct: 0,
          nonFoodPct: 0,
          totalFoodAndNonFoodPct: 0,
          otherPaidOuts: 0,
          totalPaidOuts: 0,
          totalPaidIns: 0,
          totalOperatingCost: 0,
          operatingCostPct: 0,
          totalOverShort: 0,
          paidOutsByNature: {},
        },
      };
    });

    return rows;
  }

  // FR-1.14: Monthly view: every paid out and paid in listed by its own date within the calendar month, with totals
  async getMonthlyView(user: any, storeId: string, year: number, month: number, entryType?: string) {
    this.auth.assertStoreAccess(user, storeId);
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const [paidOuts, paidIns, cashDeposits] = await Promise.all([
      this.prisma.paidOut.findMany({
        where: {
          storeId,
          date: { gte: startOfMonth, lte: endOfMonth },
          ...(entryType && entryType !== 'ALL' ? { entryType } : {}),
        },
        include: {
          nature: true,
          week: true,
          createdBy: { select: { id: true, name: true } },
          approvedBy: { select: { id: true, name: true } },
        },
        orderBy: { date: 'asc' },
      }),
      this.prisma.paidIn.findMany({
        where: {
          storeId,
          date: { gte: startOfMonth, lte: endOfMonth },
        },
        include: {
          nature: true,
          week: true,
          createdBy: { select: { id: true, name: true } },
        },
        orderBy: { date: 'asc' },
      }),
      this.prisma.cashDeposit.findMany({
        where: {
          storeId,
          date: { gte: startOfMonth, lte: endOfMonth },
        },
        include: { week: true },
        orderBy: { date: 'asc' },
      }),
    ]);

    const paidOutsByNature: Record<string, number> = {};
    let totalPaidOuts = 0;
    for (const po of paidOuts) {
      totalPaidOuts = round2(totalPaidOuts + po.amount);
      const n = po.nature.name;
      paidOutsByNature[n] = round2((paidOutsByNature[n] || 0) + po.amount);
    }

    let totalPaidIns = 0;
    for (const pi of paidIns) {
      totalPaidIns = round2(totalPaidIns + pi.amount);
    }

    let totalOverShort = 0;
    for (const cd of cashDeposits) {
      totalOverShort = round2(totalOverShort + cd.overShort);
    }

    return {
      year,
      month,
      paidOuts,
      paidIns,
      cashDeposits,
      totals: {
        totalPaidOuts,
        totalPaidIns,
        totalOverShort,
        paidOutsByNature,
      },
    };
  }

  // FR-1.15 & FR-1.18: Portfolio dashboard for Owner and Director of Operations
  async getPortfolioDashboard(user: any, weekId: string) {
    const stores = await this.prisma.store.findMany({
      where: { status: 'ACTIVE' },
      include: { entity: true },
      orderBy: { storeNo: 'asc' },
    });

    const visible = this.auth.getVisibleStoreIds(user);
    const filteredStores =
      visible === 'ALL' ? stores : stores.filter((s) => visible.includes(s.id));

    const week = await this.prisma.dennysWeek.findUnique({ where: { id: weekId } });
    if (!week) throw new NotFoundException('Selected Denny\'s week not found.');

    const storeRows = [];
    let portfolioSales = 0;
    let portfolioLabor = 0;
    let portfolioFood = 0;
    let portfolioOpCost = 0;
    let pendingApprovalsCount = 0;

    for (const store of filteredStores) {
      const recap = await this.getOrCreateRecap(user, store.id, weekId);
      const c = recap.computed;

      portfolioSales = round2(portfolioSales + c.netSale);
      portfolioLabor = round2(portfolioLabor + c.totalLabor);
      portfolioFood = round2(portfolioFood + c.totalFoodCost);
      portfolioOpCost = round2(portfolioOpCost + c.totalOperatingCost);

      const pendingCount = (recap.paidOuts || []).filter(
        (p: any) => p.approvalStatus === 'PENDING' && !p.voidedAt,
      ).length;
      pendingApprovalsCount += pendingCount;

      const laborExceeded = c.netSale > 0 && c.laborPct > store.targetLaborPct;
      const foodExceeded = c.netSale > 0 && c.foodPct > store.targetFoodPct;

      storeRows.push({
        store,
        recapId: recap.id,
        status: recap.status,
        computed: c,
        pendingPaidOutApprovals: pendingCount,
        flags: {
          laborExceeded,
          foodExceeded,
          laborVariancePct: c.netSale > 0 ? round2(c.laborPct - store.targetLaborPct) : 0,
          foodVariancePct: c.netSale > 0 ? round2(c.foodPct - store.targetFoodPct) : 0,
          notSubmittedReminder: recap.status === 'DRAFT',
        },
      });
    }

    return {
      week,
      stores: storeRows,
      portfolioTotals: {
        netSale: portfolioSales,
        totalLabor: portfolioLabor,
        laborPct: portfolioSales > 0 ? round2((portfolioLabor / portfolioSales) * 100) : 0,
        totalFoodCost: portfolioFood,
        foodPct: portfolioSales > 0 ? round2((portfolioFood / portfolioSales) * 100) : 0,
        totalOperatingCost: portfolioOpCost,
        operatingCostPct: portfolioSales > 0 ? round2((portfolioOpCost / portfolioSales) * 100) : 0,
        pendingApprovalsCount,
        openStoresCount: storeRows.filter((s) => s.status === 'DRAFT').length,
      },
    };
  }

  // FR-1.27: Legacy paid-out import with free-text reason mapping to managed natures
  async importLegacyPaidOuts(
    user: any,
    storeId: string,
    weekId: string,
    rows: Array<{
      date: string;
      amount: number;
      rawReason: string;
      description?: string;
      employeeName?: string;
      entryType?: string;
    }>,
  ) {
    this.auth.assertStoreAccess(user, storeId);
    const recap = await this.getOrCreateRecap(user, storeId, weekId);
    this.assertRecapEditable(recap);

    const natures = await this.prisma.paidOutNature.findMany();
    const natureByCode = new Map(natures.map((n) => [n.code, n]));

    const mapFreeTextToNature = (raw: string) => {
      const lower = (raw || '').toLowerCase();
      if (lower.includes('advance') || lower.includes('loan')) return natureByCode.get('ADVANCE_PAY');
      if (lower.includes('labor') || lower.includes('day labor') || lower.includes('shift cover'))
        return natureByCode.get('CASH_PAID_LABOR');
      if (lower.includes('lawn') || lower.includes('mow') || lower.includes('landscap'))
        return natureByCode.get('LANDSCAPING');
      if (lower.includes('refund') || lower.includes('customer') || lower.includes('cash back'))
        return natureByCode.get('CASH_BACK_CUSTOMER');
      if (lower.includes('food') || lower.includes('grocery') || lower.includes('heb') || lower.includes('walmart'))
        return natureByCode.get('FOOD_PAID_OUT');
      if (lower.includes('repair') || lower.includes('plumb') || lower.includes('maint') || lower.includes('handyman'))
        return natureByCode.get('MAINTENANCE');
      if (lower.includes('bonus')) return natureByCode.get('BONUS');
      if (lower.includes('office') || lower.includes('staples') || lower.includes('paper'))
        return natureByCode.get('OFFICE_SUPPLY');
      if (lower.includes('tip') || lower.includes('effort')) return natureByCode.get('EMPLOYEE_EFFORT_TIP');
      if (lower.includes('pay diff') || lower.includes('short check')) return natureByCode.get('PAY_DIFFERENCE');
      if (lower.includes('non-food') || lower.includes('supply') || lower.includes('bleach'))
        return natureByCode.get('NON_FOOD');
      return natureByCode.get('OTHER');
    };

    const sortedRows = [...rows].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );

    const createdItems = [];
    for (const row of sortedRows) {
      const matchedNature = mapFreeTextToNature(row.rawReason || row.description || '')!;
      const amount = round2(Number(row.amount || 0));
      if (amount <= 0) continue;

      const requiredLevel = await this.determineApprovalLevel(amount);
      const item = await this.prisma.paidOut.create({
        data: {
          storeId,
          weekId,
          recapId: recap.id,
          date: new Date(row.date),
          amount,
          natureId: matchedNature.id,
          description: (row.description || row.rawReason || 'Imported paid out').trim(),
          employeeName:
            row.employeeName || (matchedNature.code === 'ADVANCE_PAY' ? 'Legacy Staff Member' : null),
          entryType: row.entryType || 'LEGACY_IMPORT',
          approvalRequiredLevel: requiredLevel,
          approvalStatus: ApprovalDecision.APPROVED,
          approvedById: user.id,
          approvedAt: new Date(),
          approvalComment: `Imported & mapped from "${row.rawReason}" -> ${matchedNature.name}`,
          createdById: user.id,
        },
        include: { nature: true },
      });
      createdItems.push(item);
    }

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'WEEKLY_RECAP',
      objectId: recap.id,
      action: 'IMPORT_LEGACY_PAID_OUTS',
      newValue: { importedCount: createdItems.length },
    });

    return {
      importedCount: createdItems.length,
      recap: await this.getOrCreateRecap(user, storeId, weekId),
    };
  }

  private async getEffectiveApproverRole(user: any): Promise<Role> {
    const roleRank: Record<Role, number> = {
      [Role.OWNER]: 5,
      [Role.DIR_OPS]: 4,
      [Role.GM]: 3,
      [Role.MUM]: 3,
      [Role.ACCOUNTANT]: 2,
      [Role.SHIFT_MGR]: 1,
      [Role.VIEWER]: 0,
    };

    let bestRole: Role = user.primaryRole;
    const delegators = await this.prisma.user.findMany({
      where: { outOfOfficeDelegateId: user.id, status: 'ACTIVE' },
    });

    for (const d of delegators) {
      if ((roleRank[d.primaryRole] || 0) > (roleRank[bestRole] || 0)) {
        bestRole = d.primaryRole;
      }
    }
    return bestRole;
  }
}

