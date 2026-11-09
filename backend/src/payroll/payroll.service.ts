import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  // FR-3.06 & Section 13.3: Minimum-wage & tip-credit audit calculation
  // For tipped jobs ($2.13/hr), (cashWage * hours + tips) / hours >= minWage ($7.25).
  // Daily / shift example from Acceptance Criteria 8.3:
  // 8 hours at $2.13/hr requires $5.12/hr * 8 = $40.96 tips to reach $7.25/hr ($58.00 total).
  // With $30.00 tips, shortfall is $40.96 - $30.00 = $10.96.
  computeTipAudit(params: {
    tipped: boolean;
    cashRate: number;
    regHours: number;
    otHours: number;
    totalTips: number;
    minWage?: number;
  }) {
    const minWage = params.minWage ?? 7.25;
    const totalHours = round2(Number(params.regHours || 0) + Number(params.otHours || 0));
    if (!params.tipped || totalHours <= 0) {
      return {
        minWageRequired: minWage,
        requiredTipCreditPool: 0,
        effectiveHourlyRate: params.cashRate,
        tipShortfall: 0,
        compliant: true,
      };
    }

    const tipCreditPerHour = Math.max(0, round2(minWage - params.cashRate));
    const requiredTipCreditPool = round2(tipCreditPerHour * totalHours);
    const totalCompensation = round2(params.cashRate * totalHours + params.totalTips);
    const minimumRequiredCompensation = round2(minWage * totalHours);
    const tipShortfall = Math.max(0, round2(minimumRequiredCompensation - totalCompensation));
    const effectiveHourlyRate = round2(totalCompensation / totalHours);

    return {
      minWageRequired: minWage,
      requiredTipCreditPool,
      effectiveHourlyRate,
      tipShortfall,
      compliant: tipShortfall === 0,
    };
  }

  async listEmployees(user: any, storeId?: string) {
    const visible = this.auth.getVisibleStoreIds(user);
    const where: any = {};
    if (storeId && storeId !== 'ALL') {
      this.auth.assertStoreAccess(user, storeId);
      where.storeId = storeId;
    } else if (visible !== 'ALL') {
      where.storeId = { in: visible };
    }

    return this.prisma.employee.findMany({
      where,
      include: {
        store: { include: { entity: true } },
        jobs: true,
        advances: { where: { status: 'ACTIVE' } },
        onboardingTasks: { orderBy: { isI9Vault: 'asc' } },
      },
      orderBy: { name: 'asc' },
    });
  }

  // FR-3.01 & FR-3.05: Update employee ADP File # mapping or master pay rate
  async updateEmployeeMapping(
    user: any,
    employeeId: string,
    dto: {
      adpFileNo?: string;
      adpAssociateId?: string;
      igniteCompletionPct?: number;
      status?: string;
    },
  ) {
    const emp = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { jobs: true },
    });
    if (!emp) throw new NotFoundException('Employee not found.');
    this.auth.assertStoreAccess(user, emp.storeId);

    const updated = await this.prisma.employee.update({
      where: { id: employeeId },
      data: {
        adpFileNo: dto.adpFileNo !== undefined ? dto.adpFileNo.trim() || null : emp.adpFileNo,
        adpAssociateId:
          dto.adpAssociateId !== undefined ? dto.adpAssociateId.trim() || null : emp.adpAssociateId,
        igniteCompletionPct:
          dto.igniteCompletionPct !== undefined
            ? Number(dto.igniteCompletionPct)
            : emp.igniteCompletionPct,
        status: dto.status || emp.status,
      },
      include: { jobs: true, onboardingTasks: true },
    });

    // Refresh any open PayrollLine flags for this employee
    await this.prisma.payrollLine.updateMany({
      where: { employeeId },
      data: {
        hasUnmappedId: !updated.adpFileNo,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'EMPLOYEE',
      objectId: employeeId,
      action: 'UPDATE_ADP_MAPPING',
      oldValue: { adpFileNo: emp.adpFileNo },
      newValue: { adpFileNo: updated.adpFileNo },
    });

    return updated;
  }

  // FR-3.02 & FR-3.04: List or get bi-weekly pay periods and Consolidated Payroll
  async listPayPeriods(user: any, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.prisma.payPeriod.findMany({
      where: { storeId },
      include: {
        store: { include: { entity: true } },
        entity: true,
        payrollLines: {
          include: {
            employee: {
              include: { jobs: true, advances: { where: { status: 'ACTIVE' } } },
            },
          },
          orderBy: [{ employee: { name: 'asc' } }, { jobCode: 'asc' }],
        },
        epiExports: {
          orderBy: { version: 'desc' },
        },
      },
      orderBy: { adpWeekNo: 'desc' },
    });
  }

  // FR-3.03, FR-3.05, FR-3.06, FR-3.07: Import Xformity Payroll Detail rows into a Pay Period
  async importXformityPayroll(
    user: any,
    payPeriodId: string,
    rows: Array<{
      corporateId: string;
      name?: string;
      jobCode: string;
      jobDesc?: string;
      rate: number;
      regHours: number;
      otHours: number;
      chargedTips?: number;
      cashTips?: number;
    }>,
  ) {
    const period = await this.prisma.payPeriod.findUnique({
      where: { id: payPeriodId },
      include: { store: true },
    });
    if (!period) throw new NotFoundException('Pay period not found.');
    this.auth.assertStoreAccess(user, period.storeId);

    const createdLines = [];
    for (const r of rows) {
      const corpId = String(r.corporateId || '').trim();
      if (!corpId) continue;

      let emp = await this.prisma.employee.findUnique({
        where: { corporateId: corpId },
        include: { jobs: true, advances: { where: { status: 'ACTIVE' } } },
      });

      if (!emp) {
        emp = await this.prisma.employee.create({
          data: {
            name: r.name || `Employee ${corpId}`,
            storeId: period.storeId,
            corporateId: corpId,
            adpFileNo: null, // Unmapped until resolved!
            workState: period.store.state,
            status: 'ACTIVE',
          },
          include: { jobs: true, advances: { where: { status: 'ACTIVE' } } },
        });
      }

      const jobMatch = emp.jobs.find((j) => j.jobCode === String(r.jobCode));
      const masterRate = jobMatch ? jobMatch.payRate : Number(r.rate);
      const tipped = jobMatch ? jobMatch.tipped : Number(r.rate) < 7.25;
      const chargedTips = round2(Number(r.chargedTips || 0));
      const cashTips = round2(Number(r.cashTips || 0));
      const totalTips = round2(chargedTips + cashTips);

      const audit = this.computeTipAudit({
        tipped,
        cashRate: Number(r.rate),
        regHours: Number(r.regHours || 0),
        otHours: Number(r.otHours || 0),
        totalTips,
      });

      const activeAdvance = emp.advances?.[0];
      const advanceDeduction = activeAdvance
        ? Math.min(activeAdvance.remainingBalance, activeAdvance.installmentAmount)
        : 0;

      const line = await this.prisma.payrollLine.create({
        data: {
          payPeriodId: period.id,
          employeeId: emp.id,
          jobCode: String(r.jobCode),
          jobDesc: r.jobDesc || jobMatch?.jobDesc || 'Staff',
          tipped,
          rate: round2(Number(r.rate)),
          masterRate: round2(masterRate),
          regHours: round2(Number(r.regHours || 0)),
          otHours: round2(Number(r.otHours || 0)),
          chargedTips,
          cashTips,
          totalTips,
          minWageRequired: audit.minWageRequired,
          tipShortfall: audit.tipShortfall,
          advanceDeduction,
          hasUnmappedId: !emp.adpFileNo,
          hasRateMismatch: Math.abs(Number(r.rate) - masterRate) >= 0.01,
        },
      });
      createdLines.push(line);
    }

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'PAY_PERIOD',
      objectId: payPeriodId,
      action: 'IMPORT_XFORMITY_PAYROLL',
      newValue: { importedRows: createdLines.length },
    });

    return this.listPayPeriods(user, period.storeId);
  }

  // FR-3.05 & FR-3.08: Generate ADP EPI CSV per company code; block if unmapped Corporate ID or rate mismatch
  async generateEpiExport(user: any, payPeriodId: string) {
    if (user.primaryRole !== Role.DIR_OPS && user.primaryRole !== Role.OWNER && user.primaryRole !== Role.ACCOUNTANT) {
      throw new ForbiddenException('Only Director of Operations, Owner, or Accountant can export ADP EPI files.');
    }

    const period = await this.prisma.payPeriod.findUnique({
      where: { id: payPeriodId },
      include: {
        entity: true,
        store: true,
        payrollLines: {
          include: { employee: true },
          orderBy: [{ employee: { adpFileNo: 'asc' } }, { jobCode: 'asc' }],
        },
        epiExports: true,
      },
    });
    if (!period) throw new NotFoundException('Pay period not found.');

    // FR-3.05: Block export if any employee has no ADP file # mapping or rate mismatch
    const unmappedLines = period.payrollLines.filter(
      (l) => !l.employee.adpFileNo || l.hasUnmappedId,
    );
    if (unmappedLines.length > 0) {
      const names = unmappedLines
        .map((l) => `${l.employee.name} (Corp ID: ${l.employee.corporateId})`)
        .join(', ');
      throw new BadRequestException(
        `ADP EPI Export Blocked (FR-3.05): Employee(s) missing ADP File # mapping: ${names}. Please map Corporate ID to ADP File # before exporting.`,
      );
    }

    const mismatchedLines = period.payrollLines.filter((l) => l.hasRateMismatch);
    if (mismatchedLines.length > 0) {
      const names = mismatchedLines
        .map((l) => `${l.employee.name} ($${l.rate} vs Master $${l.masterRate})`)
        .join(', ');
      throw new BadRequestException(
        `ADP EPI Export Blocked (FR-3.05): Pay rate mismatch detected for: ${names}.`,
      );
    }

    const coCode = period.entity.adpCompanyCode;
    const storeFolder = period.store.storeNo.padStart(6, '0');
    const batchId = `${coCode}W${period.adpWeekNo}`;
    const version = (period.epiExports?.length || 0) + 1;

    const header = [
      'Co Code',
      'Batch ID',
      'File #',
      'Employee Name',
      'Job Code',
      'Temp Rate',
      'Reg Hours',
      'O/T Hours',
      'Earnings 3 Code',
      'Earnings 3 Amount',
      'Tip MakeUp Amount',
      'Ded Code',
      'Ded Amount',
    ];

    const rows = period.payrollLines.map((l) => [
      coCode,
      batchId,
      l.employee.adpFileNo,
      `"${l.employee.name}"`,
      l.jobCode,
      l.rate.toFixed(2),
      l.regHours.toFixed(2),
      l.otHours.toFixed(2),
      l.totalTips > 0 ? 'T' : '',
      l.totalTips > 0 ? l.totalTips.toFixed(2) : '0.00',
      l.tipShortfall > 0 ? l.tipShortfall.toFixed(2) : '0.00',
      l.advanceDeduction > 0 ? 'ADV' : '',
      l.advanceDeduction > 0 ? l.advanceDeduction.toFixed(2) : '0.00',
    ]);

    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');

    const auditSummary = {
      storeFolder,
      coCode,
      batchId,
      totalLines: period.payrollLines.length,
      compliantRows: period.payrollLines.filter((l) => l.tipShortfall === 0).length,
      nonCompliantRowsFlaggedWithMakeUp: period.payrollLines.filter((l) => l.tipShortfall > 0)
        .length,
      totalTipShortfallMakeUp: round2(
        period.payrollLines.reduce((acc, l) => acc + l.tipShortfall, 0),
      ),
      totalAdvanceRecovered: round2(
        period.payrollLines.reduce((acc, l) => acc + l.advanceDeduction, 0),
      ),
    };

    const createdExport = await this.prisma.epiExport.create({
      data: {
        payPeriodId: period.id,
        companyCode: coCode,
        storeFolder,
        batchId,
        version,
        csvContent,
        auditSummary,
        createdById: user.id,
      },
    });

    await this.prisma.payPeriod.update({
      where: { id: period.id },
      data: { status: 'EXPORTED' },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'EPI_EXPORT',
      objectId: createdExport.id,
      action: 'GENERATE_ADP_EPI_CSV',
      newValue: auditSummary,
    });

    return createdExport;
  }

  // FR-3.20: One action runs all 5 stores and produces per-store folder outputs (007916, 008615, 007631, 008594, 009318)
  async runAllStoresPayrollBatch(user: any, adpWeekNo = 45) {
    const periods = await this.prisma.payPeriod.findMany({
      where: { adpWeekNo },
      include: {
        store: true,
        entity: true,
        payrollLines: { include: { employee: true } },
      },
      orderBy: { store: { storeNo: 'asc' } },
    });

    const results = [];
    for (const p of periods) {
      const unmapped = p.payrollLines.filter((l) => !l.employee.adpFileNo || l.hasUnmappedId);
      if (unmapped.length > 0) {
        results.push({
          storeNo: p.store.storeNo,
          storeFolder: p.store.storeNo.padStart(6, '0'),
          companyCode: p.entity.adpCompanyCode,
          status: 'BLOCKED_UNMAPPED_ID',
          message: `${unmapped.length} employee(s) missing ADP File #`,
        });
      } else {
        const exp = await this.generateEpiExport(user, p.id);
        results.push({
          storeNo: p.store.storeNo,
          storeFolder: exp.storeFolder,
          companyCode: exp.companyCode,
          status: 'SUCCESS',
          batchId: exp.batchId,
          auditSummary: exp.auditSummary,
          csvContent: exp.csvContent,
        });
      }
    }

    return results;
  }

  // FR-3.10: Cash Advance Ledger
  async listAdvances(user: any, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.prisma.advance.findMany({
      where: { storeId },
      include: { employee: true, store: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAdvance(
    user: any,
    dto: {
      storeId: string;
      employeeId: string;
      originalAmount: number;
      totalInstallments: number;
      notes?: string;
    },
  ) {
    this.auth.assertStoreAccess(user, dto.storeId);
    const originalAmount = round2(Number(dto.originalAmount));
    const totalInstallments = Math.max(1, Number(dto.totalInstallments || 3));
    const installmentAmount = round2(originalAmount / totalInstallments);

    const created = await this.prisma.advance.create({
      data: {
        storeId: dto.storeId,
        employeeId: dto.employeeId,
        originalAmount,
        totalInstallments,
        installmentAmount,
        remainingBalance: originalAmount,
        notes: dto.notes || null,
        status: 'ACTIVE',
      },
      include: { employee: true },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'ADVANCE',
      objectId: created.id,
      action: 'CREATE_CASH_ADVANCE',
      newValue: created,
    });

    return created;
  }

  // FR-3.12, FR-3.14, FR-3.21: Applicants & State-Specific Onboarding Checklists (TX, OK, LA)
  buildStateOnboardingTasks(workState: string, hireDate: Date) {
    const stateTaxTitle =
      workState === 'OK'
        ? 'Oklahoma Form OK-W-4 (State Withholding — Mandatory for Tulsa #8594)'
        : workState === 'LA'
          ? 'Louisiana Form L-4 (Employee Withholding Exemption — Mandatory for Lake Charles #9318)'
          : 'Texas State Withholding (No State Income Tax Form Required — Verified)';

    // NFR-S5 & FR-3.14: I-9 retention 3 years after hire
    const i9Retention = new Date(hireDate.getTime() + 3 * 365 * 24 * 60 * 60 * 1000);

    return [
      {
        taskType: 'PERSONAL_INFO',
        title: '1. Personal Information & Emergency Contact Sheet',
        stateRule: 'ALL',
        isI9Vault: false,
        requiredBeforeSchedule: true,
        completed: false,
      },
      {
        taskType: 'FED_W4',
        title: '2. Federal Form W-4 (Employee Withholding Certificate)',
        stateRule: 'ALL',
        isI9Vault: false,
        requiredBeforeSchedule: true,
        completed: false,
      },
      {
        taskType: 'STATE_TAX_FORM',
        title: `3. ${stateTaxTitle}`,
        stateRule: workState,
        isI9Vault: false,
        requiredBeforeSchedule: true,
        completed: workState === 'TX', // Auto-satisfied in TX since no state income tax form
      },
      {
        taskType: 'I9_SECTION_1',
        title: '4. Form I-9 Section 1 (Completed by Day 1 — Stored in Restricted I-9 Vault)',
        stateRule: 'ALL',
        isI9Vault: true,
        retentionDate: i9Retention,
        requiredBeforeSchedule: true,
        completed: false,
      },
      {
        taskType: 'I9_SECTION_2',
        title: '5. Form I-9 Section 2 ID Verification (Within 3 Business Days — Restricted I-9 Vault)',
        stateRule: 'ALL',
        isI9Vault: true,
        retentionDate: i9Retention,
        requiredBeforeSchedule: true,
        completed: false,
      },
      {
        taskType: 'HANDBOOK_ACK',
        title: '6. Employee Handbook & Policies Acknowledgment',
        stateRule: 'ALL',
        isI9Vault: false,
        requiredBeforeSchedule: true,
        completed: false,
      },
      {
        taskType: 'UNIFORM_DRUG_OPENCHECK',
        title: '7. Uniform Deduction, Drug Test & Open-Check Contract Sign-Off',
        stateRule: 'ALL',
        isI9Vault: false,
        requiredBeforeSchedule: true,
        completed: false,
      },
      {
        taskType: 'DIRECT_DEPOSIT',
        title: '8. Direct Deposit / Paycard Election Form',
        stateRule: 'ALL',
        isI9Vault: false,
        requiredBeforeSchedule: false,
        completed: false,
      },
    ];
  }

  async toggleOnboardingTask(user: any, taskId: string, completed: boolean) {
    const task = await this.prisma.onboardingTask.findUnique({
      where: { id: taskId },
      include: { employee: true },
    });
    if (!task) throw new NotFoundException('Onboarding task not found.');
    this.auth.assertStoreAccess(user, task.employee.storeId);

    const updated = await this.prisma.onboardingTask.update({
      where: { id: taskId },
      data: {
        completed,
        completedOn: completed ? new Date() : null,
      },
    });

    // Check if all required tasks are now complete -> activate employee
    const allTasks = await this.prisma.onboardingTask.findMany({
      where: { employeeId: task.employeeId },
    });
    const allReqDone = allTasks
      .filter((t) => t.requiredBeforeSchedule)
      .every((t) => t.completed);

    if (allReqDone) {
      await this.prisma.employee.update({
        where: { id: task.employeeId },
        data: { status: 'ACTIVE' },
      });
    }

    return updated;
  }

  async listApplicants(user: any, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.prisma.applicant.findMany({
      where: { storeId },
      include: { store: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  // FR-3.21 & FR-3.12: Accepting an applicant offer creates an Employee and starts state onboarding checklist
  async acceptApplicantOffer(user: any, applicantId: string) {
    const app = await this.prisma.applicant.findUnique({
      where: { id: applicantId },
      include: { store: true },
    });
    if (!app) throw new NotFoundException('Applicant not found.');
    this.auth.assertStoreAccess(user, app.storeId);

    const hireDate = new Date();
    const corpId = `XF-${app.store.storeNo}-${Math.floor(1000 + Math.random() * 9000)}`;
    const isServer = app.position.toLowerCase().includes('server');

    const newEmp = await this.prisma.employee.create({
      data: {
        name: app.name,
        storeId: app.storeId,
        corporateId: corpId,
        adpFileNo: null,
        hireDate,
        status: 'ONBOARDING',
        workState: app.store.state,
        igniteCompletionPct: 25,
        trainingSignedOff: false,
        jobs: {
          create: [
            {
              storeId: app.storeId,
              jobCode: isServer ? '5' : '4',
              jobDesc: app.position,
              payRate: isServer ? 2.13 : 13.5,
              tipped: isServer,
            },
          ],
        },
        onboardingTasks: {
          create: this.buildStateOnboardingTasks(app.store.state, hireDate),
        },
      },
      include: { jobs: true, onboardingTasks: true },
    });

    await this.prisma.applicant.update({
      where: { id: applicantId },
      data: {
        status: 'OFFER_ACCEPTED',
        employeeId: newEmp.id,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'APPLICANT',
      objectId: applicantId,
      action: 'ACCEPT_OFFER_START_ONBOARDING',
      newValue: { employeeId: newEmp.id, state: app.store.state },
    });

    return newEmp;
  }

  // FR-3.15 & FR-3.12: Weekly FOH/BOH Schedule Builder (blocks employees with incomplete required onboarding)
  async listScheduleShifts(user: any, storeId: string, weekId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.prisma.scheduleShift.findMany({
      where: { storeId, weekId },
      include: {
        employee: { include: { onboardingTasks: true, jobs: true } },
      },
      orderBy: [{ date: 'asc' }, { shiftType: 'asc' }],
    });
  }

  async createScheduleShift(
    user: any,
    dto: {
      storeId: string;
      weekId: string;
      employeeId: string;
      date: string;
      shiftType: string;
      station: string;
      scheduledHours?: number;
    },
  ) {
    this.auth.assertStoreAccess(user, dto.storeId);

    const scheduleWeek = await this.prisma.scheduleWeek.findUnique({
      where: { storeId_weekId: { storeId: dto.storeId, weekId: dto.weekId } },
    });
    if (scheduleWeek?.status === 'PUBLISHED') {
      throw new BadRequestException('This schedule is published. Unpublish it before making changes.');
    }

    const emp = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { onboardingTasks: true, jobs: true },
    });
    if (!emp) throw new NotFoundException('Employee not found.');

    // FR-3.12: Employee cannot be scheduled until required onboarding items are done
    const incompleteRequired = emp.onboardingTasks.filter(
      (t) => t.requiredBeforeSchedule && !t.completed,
    );
    if (incompleteRequired.length > 0) {
      throw new BadRequestException(
        `Cannot schedule ${emp.name} (FR-3.12): ${incompleteRequired.length} required onboarding item(s) are still incomplete (${incompleteRequired.map((t) => t.taskType).join(', ')}).`,
      );
    }

    const hours = Number(dto.scheduledHours || 12);
    const rate = emp.jobs[0]?.payRate || 12.0;
    const laborCost = round2(hours * rate);

    return this.prisma.scheduleShift.create({
      data: {
        storeId: dto.storeId,
        weekId: dto.weekId,
        employeeId: dto.employeeId,
        date: new Date(dto.date),
        shiftType: dto.shiftType,
        station: dto.station,
        scheduledHours: hours,
        hourlyRate: rate,
        laborCost,
      },
      include: { employee: true },
    });
  }
}

