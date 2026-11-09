import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class PerformanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // FR-5.01 to FR-5.06: KPI Scorecard, Speed of Service, Google Reviews, Steritech/RRA Audits & Action Plans
  async getPortfolioScorecardAndReviews(storeId?: string) {
    const kpiSnapshots = await this.prisma.kpiSnapshot.findMany({
      include: { store: { include: { entity: true } } },
      orderBy: { store: { storeNo: 'asc' } },
    });

    const speedLogs = await this.prisma.speedOfServiceLog.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true },
    });

    const reviews = await this.prisma.guestReview.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true },
      orderBy: { date: 'desc' },
    });

    // Build Cross-Store Review Theme Matrix (FR-5.04)
    const allReviews = await this.prisma.guestReview.findMany({ include: { store: true } });
    const themeCounts: Record<string, number> = {};
    for (const r of allReviews) {
      for (const tag of r.themeTags || []) {
        themeCounts[tag] = (themeCounts[tag] || 0) + 1;
      }
    }

    const audits = await this.prisma.storeAudit.findMany({
      where: storeId ? { storeId } : undefined,
      include: {
        store: true,
        findings: { orderBy: { dueOn: 'asc' } },
      },
      orderBy: { auditDate: 'desc' },
    });

    const actionTasks = await this.prisma.actionPlanTask.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true },
      orderBy: { dueOn: 'asc' },
    });

    return {
      kpiSnapshots,
      speedLogs,
      reviews,
      themeMatrix: themeCounts,
      audits,
      actionTasks,
    };
  }

  async createActionPlanTask(user: any, body: any) {
    const created = await this.prisma.actionPlanTask.create({
      data: {
        storeId: body.storeId,
        sourceType: body.sourceType || 'KPI_RED',
        sourceRef: body.sourceRef || 'Manual Director of Ops Escalation',
        title: body.title,
        description: body.description || '',
        assignedGm: body.assignedGm || 'Store GM',
        dueOn: body.dueOn ? new Date(body.dueOn) : new Date(Date.now() + 7 * 86400000),
        status: 'OPEN',
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'ActionPlanTask',
      objectId: created.id,
      action: 'CREATE_ACTION_PLAN_TASK',
      newValue: { title: created.title, assignedGm: created.assignedGm, sourceType: created.sourceType },
    });

    return this.getPortfolioScorecardAndReviews(body.storeId);
  }

  async updateActionPlanStatus(user: any, taskId: string, status: string) {
    const updated = await this.prisma.actionPlanTask.update({
      where: { id: taskId },
      data: {
        status,
        closedOn: status === 'CLOSED' ? new Date() : null,
      },
    });
    return this.getPortfolioScorecardAndReviews(updated.storeId);
  }

  async respondToReview(user: any, reviewId: string, responseText: string) {
    const updated = await this.prisma.guestReview.update({
      where: { id: reviewId },
      data: {
        responseText,
        responseStatus: 'RESPONDED',
      },
    });
    return this.getPortfolioScorecardAndReviews(updated.storeId);
  }

  // FR-5.07 to FR-5.12, FR-5.17, FR-5.18: Equipment, Work Orders, Insurance (McGriff), Permits, Leases & Vault
  async getFacilitiesAndCompliance(storeId?: string) {
    const equipments = await this.prisma.equipment.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true, workOrders: true },
      orderBy: { purchasedOn: 'desc' },
    });

    const workOrders = await this.prisma.workOrder.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true, equipment: true },
      orderBy: { reportedOn: 'desc' },
    });

    const insurancePolicies = await this.prisma.insurancePolicy.findMany({
      include: { entity: true, claims: true },
      orderBy: { renewsOn: 'asc' },
    });

    const insuranceClaims = await this.prisma.insuranceClaim.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true, policy: true },
      orderBy: { incidentDate: 'desc' },
    });

    const approvedVendors = await this.prisma.approvedVendor.findMany({
      orderBy: { vendorName: 'asc' },
    });

    const permits = await this.prisma.permitLicense.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true },
      orderBy: { expiresOn: 'asc' },
    });

    const leases = await this.prisma.storeLease.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true },
    });

    const vaultDocs = await this.prisma.vaultDocument.findMany({
      include: { entity: true },
      orderBy: { uploadedAt: 'desc' },
    });

    return {
      equipments,
      workOrders,
      insurancePolicies,
      insuranceClaims,
      approvedVendors,
      permits,
      leases,
      vaultDocs,
    };
  }

  async createWorkOrder(user: any, body: any) {
    const created = await this.prisma.workOrder.create({
      data: {
        storeId: body.storeId,
        equipmentId: body.equipmentId || null,
        issueDescription: body.issueDescription,
        vendorDispatched: body.vendorDispatched,
        cost: Number(body.cost || 0),
        downtimeHours: Number(body.downtimeHours || 0),
        photoFileName: body.photoFileName || null,
        linkedInvoiceNo: body.linkedInvoiceNo || null,
        status: 'OPEN',
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'WorkOrder',
      objectId: created.id,
      action: 'CREATE_WORK_ORDER',
      newValue: { vendorDispatched: created.vendorDispatched, cost: created.cost, issueDescription: created.issueDescription },
    });

    return this.getFacilitiesAndCompliance(body.storeId);
  }

  // FR-5.13, FR-5.15, FR-5.19, FR-5.20: Marketing Campaigns, Menu Pricing & M&A Acquisition Pipeline
  async getGrowthAndMarketing(storeId?: string) {
    const campaigns = await this.prisma.marketingCampaign.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true },
      orderBy: { startsOn: 'desc' },
    });

    const menuPrices = await this.prisma.menuPriceItem.findMany({
      where: storeId ? { storeId } : undefined,
      include: { store: true },
      orderBy: { plu: 'asc' },
    });

    const acquisitionTargets = await this.prisma.acquisitionTarget.findMany({
      orderBy: { createdAt: 'asc' },
    });

    return {
      campaigns,
      menuPrices,
      acquisitionTargets,
    };
  }

  async toggleAcquisitionChecklistItem(user: any, targetId: string, itemIndex: number) {
    const target = await this.prisma.acquisitionTarget.findUnique({ where: { id: targetId } });
    if (!target) throw new NotFoundException('Acquisition target not found');

    const checklist = Array.isArray(target.dueDiligenceChecklist)
      ? [...(target.dueDiligenceChecklist as any[])]
      : [];

    if (checklist[itemIndex]) {
      checklist[itemIndex] = {
        ...checklist[itemIndex],
        received: !checklist[itemIndex].received,
      };
    }

    await this.prisma.acquisitionTarget.update({
      where: { id: targetId },
      data: { dueDiligenceChecklist: checklist },
    });

    return this.getGrowthAndMarketing();
  }
}

