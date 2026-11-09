import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApprovalDecision, ApprovalLevel, ExpenseStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { ApprovalRulesService } from '../master-data/approval-rules.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly approvalRules: ApprovalRulesService,
    private readonly notifications: NotificationsService,
  ) {}

  async listExpenses(user: any, storeId?: string) {
    const visible = this.auth.getVisibleStoreIds(user);
    const where: any = {};

    if (storeId && storeId !== 'ALL') {
      this.auth.assertStoreAccess(user, storeId);
      where.storeId = storeId;
    } else if (visible !== 'ALL') {
      where.storeId = { in: visible };
    }

    return this.prisma.expenseRequest.findMany({
      where,
      include: {
        store: { include: { entity: true } },
        requester: { select: { id: true, name: true, email: true, primaryRole: true } },
        approvedBy: { select: { id: true, name: true, email: true, primaryRole: true } },
        paidBy: { select: { id: true, name: true, email: true, primaryRole: true } },
        bookedBy: { select: { id: true, name: true, email: true, primaryRole: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createExpenseRequest(
    user: any,
    dto: {
      storeId: string;
      vendor: string;
      category: string;
      description: string;
      amount: number;
      invoiceNumber?: string;
      receiptFileName?: string;
      ownerNote?: string;
    },
  ) {
    this.auth.assertStoreAccess(user, dto.storeId);

    const amount = Math.round(Number(dto.amount) * 100) / 100;
    if (amount <= 0) {
      throw new BadRequestException('Expense amount must be greater than $0.00.');
    }

    // Base level from FR-1.11, using the configurable approval limits
    let requiredLevel: ApprovalLevel = await this.approvalRules.levelFor('EXPENSE_REQUEST', amount);

    // FR-1.24: "No one approves their own request; it goes to the next level up.
    // A requester who is the Owner is logged as owner-approved with a note."
    let status: ExpenseStatus = ExpenseStatus.SUBMITTED;
    let isOwnerSelfAppr = false;
    let approvedById: string | null = null;
    let approvedAt: Date | null = null;
    let approvalComment: string | null = null;

    if (user.primaryRole === Role.OWNER) {
      requiredLevel = ApprovalLevel.OWNER;
      status = ExpenseStatus.APPROVED;
      isOwnerSelfAppr = true;
      approvedById = user.id;
      approvedAt = new Date();
      approvalComment =
        dto.ownerNote?.trim() || 'Owner-requested & logged as Owner-approved (FR-1.24)';
    } else if (user.primaryRole === Role.DIR_OPS) {
      // Goes to next level up -> OWNER
      requiredLevel = ApprovalLevel.OWNER;
    } else if (user.primaryRole === Role.GM || user.primaryRole === Role.MUM) {
      // If GM requests <= $100, since no one approves their own request (FR-1.24), it routes to DIR_OPS
      if (requiredLevel === ApprovalLevel.GM) {
        requiredLevel = ApprovalLevel.DIR_OPS;
      }
    }

    const created = await this.prisma.expenseRequest.create({
      data: {
        storeId: dto.storeId,
        requesterId: user.id,
        vendor: dto.vendor.trim(),
        category: dto.category.trim(),
        description: dto.description.trim(),
        amount,
        invoiceNumber: dto.invoiceNumber?.trim() || null,
        receiptFileName: dto.receiptFileName || null,
        requiredLevel,
        status,
        isOwnerSelfAppr,
        approvedById,
        approvedAt,
        approvalComment,
      },
      include: {
        store: true,
        requester: { select: { id: true, name: true, primaryRole: true } },
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'EXPENSE_REQUEST',
      objectId: created.id,
      action: isOwnerSelfAppr ? 'CREATE_AND_OWNER_APPROVE' : 'SUBMIT_EXPENSE',
      newValue: created,
    });

    if (status === ExpenseStatus.SUBMITTED) {
      await this.notifications.notifyApprovers(
        requiredLevel,
        dto.storeId,
        {
          type: 'EXPENSE_PENDING',
          title: `Expense $${amount.toFixed(2)} needs approval`,
          body: `${user.name} requested $${amount.toFixed(2)} for ${created.vendor} (${created.category}) at #${created.store.storeNo}: ${created.description}`,
          link: '/portal?tab=APPROVALS',
        },
        user.id,
      );
    }

    return created;
  }

  async decideExpense(
    user: any,
    expenseId: string,
    dto: { decision: 'APPROVED' | 'REJECTED'; comment?: string },
  ) {
    const exp = await this.prisma.expenseRequest.findUnique({ where: { id: expenseId } });
    if (!exp) throw new NotFoundException('Expense request not found.');
    this.auth.assertStoreAccess(user, exp.storeId);

    if (exp.status !== ExpenseStatus.SUBMITTED) {
      throw new BadRequestException(`Expense request is already in ${exp.status} status.`);
    }

    // FR-1.24: No one approves their own request
    if (exp.requesterId === user.id && user.primaryRole !== Role.OWNER) {
      throw new ForbiddenException(
        'No one may approve their own expense request; it must be approved by the next level up (FR-1.24).',
      );
    }

    const effectiveRole = await this.getEffectiveRole(user);

    if (exp.requiredLevel === ApprovalLevel.OWNER && effectiveRole !== Role.OWNER) {
      throw new ForbiddenException(
        `This expense ($${exp.amount.toFixed(2)}) requires Owner approval (FR-1.11 / FR-1.24).`,
      );
    }

    if (
      exp.requiredLevel === ApprovalLevel.DIR_OPS &&
      effectiveRole !== Role.DIR_OPS &&
      effectiveRole !== Role.OWNER
    ) {
      throw new ForbiddenException(
        `This expense ($${exp.amount.toFixed(2)}) requires Director of Operations or Owner approval (FR-1.11).`,
      );
    }

    if (
      exp.requiredLevel === ApprovalLevel.GM &&
      !([Role.GM, Role.MUM, Role.DIR_OPS, Role.OWNER] as Role[]).includes(effectiveRole)
    ) {
      throw new ForbiddenException('You do not have approval authority for this expense.');
    }

    const newStatus =
      dto.decision === 'APPROVED' ? ExpenseStatus.APPROVED : ExpenseStatus.REJECTED;

    const updated = await this.prisma.expenseRequest.update({
      where: { id: expenseId },
      data: {
        status: newStatus,
        approvedById: user.id,
        approvedAt: new Date(),
        approvalComment:
          dto.comment?.trim() ||
          (effectiveRole !== user.primaryRole
            ? `Approved via Out-of-Office delegation (${effectiveRole})`
            : `Decided by ${user.name}`),
      },
      include: {
        store: true,
        requester: { select: { id: true, name: true, primaryRole: true } },
        approvedBy: { select: { id: true, name: true, primaryRole: true } },
      },
    });

    await this.prisma.approval.create({
      data: {
        objectType: 'EXPENSE_REQUEST',
        objectId: expenseId,
        amount: exp.amount,
        levelRequired: exp.requiredLevel,
        decidedById: user.id,
        decision:
          dto.decision === 'APPROVED' ? ApprovalDecision.APPROVED : ApprovalDecision.REJECTED,
        comment: updated.approvalComment,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'EXPENSE_REQUEST',
      objectId: expenseId,
      action: `EXPENSE_${newStatus}`,
      oldValue: { status: exp.status },
      newValue: { status: newStatus, comment: updated.approvalComment },
    });

    await this.notifications.notifyUsers(
      [exp.requesterId],
      {
        type: 'EXPENSE_DECIDED',
        title: `Expense $${exp.amount.toFixed(2)} ${newStatus.toLowerCase()}`,
        body: `${user.name} ${newStatus.toLowerCase()} your expense request for ${exp.vendor}.${updated.approvalComment ? ' Comment: ' + updated.approvalComment : ''}`,
        link: '/portal?tab=EXPENSES',
        storeId: exp.storeId,
      },
      { excludeUserId: user.id },
    );
    if (newStatus === ExpenseStatus.APPROVED) {
      await this.notifications.notifyRoles([Role.ACCOUNTANT], exp.storeId, {
        type: 'EXPENSE_READY_TO_PAY',
        title: `Approved expense ready to pay: $${exp.amount.toFixed(2)}`,
        body: `${exp.vendor} — ${exp.description} (#${updated.store.storeNo}).`,
        link: '/portal?tab=EXPENSES',
      });
    }

    return updated;
  }

  // FR-1.23: Accountant records payment method, date and reference (Approved -> Paid)
  async markPaid(
    user: any,
    expenseId: string,
    dto: { paymentMethod: string; paymentRef: string; paidOn?: string },
  ) {
    if (user.primaryRole !== Role.ACCOUNTANT && user.primaryRole !== Role.OWNER) {
      throw new ForbiddenException(
        'Only the Accountant (or Owner) can record expense payments (FR-1.23).',
      );
    }

    const exp = await this.prisma.expenseRequest.findUnique({ where: { id: expenseId } });
    if (!exp) throw new NotFoundException('Expense request not found.');
    if (exp.status !== ExpenseStatus.APPROVED) {
      throw new BadRequestException('Only APPROVED expenses can be marked as PAID.');
    }

    const updated = await this.prisma.expenseRequest.update({
      where: { id: expenseId },
      data: {
        status: ExpenseStatus.PAID,
        paidById: user.id,
        paidOn: dto.paidOn ? new Date(dto.paidOn) : new Date(),
        paymentMethod: dto.paymentMethod.trim(),
        paymentRef: dto.paymentRef.trim(),
      },
      include: {
        store: true,
        requester: { select: { id: true, name: true, primaryRole: true } },
        approvedBy: { select: { id: true, name: true, primaryRole: true } },
        paidBy: { select: { id: true, name: true, primaryRole: true } },
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'EXPENSE_REQUEST',
      objectId: expenseId,
      action: 'MARK_PAID',
      oldValue: { status: exp.status },
      newValue: {
        status: ExpenseStatus.PAID,
        paymentMethod: dto.paymentMethod,
        paymentRef: dto.paymentRef,
      },
    });

    return updated;
  }

  // FR-1.23: Accountant books the paid expense into GL (Paid -> Booked)
  async markBooked(user: any, expenseId: string, dto: { glCode: string }) {
    if (user.primaryRole !== Role.ACCOUNTANT && user.primaryRole !== Role.OWNER) {
      throw new ForbiddenException(
        'Only the Accountant (or Owner) can book expenses into the ledger (FR-1.23).',
      );
    }

    const exp = await this.prisma.expenseRequest.findUnique({ where: { id: expenseId } });
    if (!exp) throw new NotFoundException('Expense request not found.');
    if (exp.status !== ExpenseStatus.PAID) {
      throw new BadRequestException('Only PAID expenses can be marked as BOOKED.');
    }

    const updated = await this.prisma.expenseRequest.update({
      where: { id: expenseId },
      data: {
        status: ExpenseStatus.BOOKED,
        bookedById: user.id,
        bookedAt: new Date(),
        glCode: dto.glCode.trim(),
      },
      include: {
        store: true,
        requester: { select: { id: true, name: true, primaryRole: true } },
        approvedBy: { select: { id: true, name: true, primaryRole: true } },
        paidBy: { select: { id: true, name: true, primaryRole: true } },
        bookedBy: { select: { id: true, name: true, primaryRole: true } },
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'EXPENSE_REQUEST',
      objectId: expenseId,
      action: 'MARK_BOOKED',
      oldValue: { status: exp.status },
      newValue: { status: ExpenseStatus.BOOKED, glCode: dto.glCode },
    });

    return updated;
  }

  private async getEffectiveRole(user: any): Promise<Role> {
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

