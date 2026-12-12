import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { PayrollService } from '../payroll/payroll.service';

export const EMPLOYEE_STATUSES = ['ONBOARDING', 'ACTIVE', 'LEAVE', 'TERMINATED'] as const;
const STATES = ['TX', 'OK', 'LA'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function parseDate(v: string | undefined, field: string): Date | undefined {
  if (!v) return undefined;
  const d = new Date(v.length === 10 ? v + 'T12:00:00.000Z' : v);
  if (isNaN(d.getTime())) throw new BadRequestException(`${field} is not a valid date.`);
  return d;
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly payroll: PayrollService,
  ) {}

  private log(actor: any, id: string, action: string, oldValue?: any, newValue?: any) {
    return this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'EMPLOYEE',
      objectId: id,
      action,
      oldValue,
      newValue,
    });
  }

  async list(user: any, q: { storeId?: string; status?: string; search?: string }) {
    const visible = this.auth.getVisibleStoreIds(user);
    const where: any = {};
    if (q.storeId && q.storeId !== 'ALL') {
      this.auth.assertStoreAccess(user, q.storeId);
      where.storeId = q.storeId;
    } else if (visible !== 'ALL') {
      where.storeId = { in: visible };
    }
    if (q.status && q.status !== 'ALL') where.status = q.status;
    if (q.search) {
      where.OR = [
        { name: { contains: q.search, mode: 'insensitive' } },
        { corporateId: { contains: q.search, mode: 'insensitive' } },
        { email: { contains: q.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.employee.findMany({
      where,
      include: {
        store: { select: { id: true, storeNo: true, city: true } },
        jobs: true,
        weeklySalaries: { where: { endedOn: null }, orderBy: { effectiveOn: 'desc' }, take: 1 },
        _count: { select: { onboardingTasks: { where: { completed: false, requiredBeforeSchedule: true } } } },
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });
  }

  async get(user: any, id: string) {
    const emp = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        store: { select: { id: true, storeNo: true, city: true, state: true } },
        jobs: true,
        onboardingTasks: { orderBy: { isI9Vault: 'asc' } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
        rateHistory: { orderBy: { createdAt: 'desc' } },
        weeklySalaries: { orderBy: { effectiveOn: 'desc' } },
      },
    });
    if (!emp) throw new NotFoundException('Employee not found.');
    this.auth.assertStoreAccess(user, emp.storeId);
    return emp;
  }

  async create(
    user: any,
    dto: {
      name: string;
      storeId: string;
      email?: string;
      phone?: string;
      corporateId?: string;
      xformityEmpNo?: string;
      adpFileNo?: string;
      hireDate?: string;
      workState?: string;
      payType?: string;
      jobs?: { jobCode: string; payRate?: number }[];
      weeklySalary?: number;
    },
  ) {
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Employee name is required.');
    if (!dto.storeId) throw new BadRequestException('Store is required.');
    this.auth.assertStoreAccess(user, dto.storeId);
    if (dto.email && !EMAIL_RE.test(dto.email.trim())) throw new BadRequestException('Email address is not valid.');
    const store = await this.prisma.store.findUnique({ where: { id: dto.storeId } });
    if (!store) throw new NotFoundException('Store not found.');
    const workState = (dto.workState || store.state || 'TX').toUpperCase();
    if (!STATES.includes(workState)) throw new BadRequestException('Work state must be TX, OK or LA.');
    const payType = dto.payType === 'SALARY' ? 'SALARY' : 'HOURLY';
    const hireDate = parseDate(dto.hireDate, 'Hire date') || new Date();
    const corporateId = dto.corporateId?.trim() || `NEW-${store.storeNo}-${randomBytes(3).toString('hex').toUpperCase()}`;

    const jobs = dto.jobs || [];
    if (payType === 'HOURLY' && jobs.length === 0) throw new BadRequestException('Add at least one job for an hourly employee.');
    const titles = await this.prisma.jobTitle.findMany({ where: { code: { in: jobs.map((j) => j.jobCode) } } });
    for (const j of jobs) {
      if (!titles.find((t) => t.code === j.jobCode)) throw new BadRequestException(`Unknown job code ${j.jobCode}.`);
    }
    if (payType === 'SALARY' && !(Number(dto.weeklySalary) > 0)) {
      throw new BadRequestException('Weekly salary is required for a salaried employee.');
    }

    let emp;
    try {
      emp = await this.prisma.employee.create({
        data: {
          name,
          storeId: dto.storeId,
          email: dto.email?.trim() || null,
          phone: dto.phone?.trim() || null,
          corporateId,
          xformityEmpNo: dto.xformityEmpNo?.trim() || null,
          adpFileNo: dto.adpFileNo?.trim() || null,
          hireDate,
          workState,
          payType,
          status: 'ONBOARDING',
          trainingSignedOff: false,
          igniteCompletionPct: 0,
        },
      });
    } catch (e: any) {
      if (e?.code === 'P2002') throw new BadRequestException(`Corporate ID ${corporateId} is already used.`);
      throw e;
    }

    for (const j of jobs) {
      const t = titles.find((x) => x.code === j.jobCode);
      const rate = j.payRate !== undefined && j.payRate !== null ? round2(Number(j.payRate)) : t.defaultRate;
      await this.prisma.employeeJob.create({
        data: { employeeId: emp.id, storeId: dto.storeId, jobCode: t.code, jobDesc: t.name, payRate: rate, tipped: t.tipped },
      });
      await this.prisma.employeeJobRateHistory.create({
        data: { employeeId: emp.id, jobCode: t.code, oldRate: null, newRate: rate, effectiveOn: hireDate, reason: 'Hired', changedById: user.id },
      });
    }
    if (payType === 'SALARY') {
      await this.prisma.employeeWeeklySalary.create({
        data: { employeeId: emp.id, amount: round2(Number(dto.weeklySalary)), effectiveOn: hireDate, notes: 'Starting salary', createdById: user.id },
      });
    }
    await this.prisma.employeeStatusHistory.create({
      data: { employeeId: emp.id, fromStatus: null, toStatus: 'ONBOARDING', effectiveOn: hireDate, reason: 'New hire', changedById: user.id },
    });
    const tasks = this.payroll.buildStateOnboardingTasks(workState, hireDate);
    if (tasks?.length) {
      await this.prisma.onboardingTask.createMany({ data: tasks.map((t: any) => ({ ...t, employeeId: emp.id })) });
    }
    await this.log(user, emp.id, 'CREATE_EMPLOYEE', undefined, { name, storeId: dto.storeId, jobs, payType });
    return this.get(user, emp.id);
  }

  async update(
    user: any,
    id: string,
    dto: { name?: string; email?: string; phone?: string; adpFileNo?: string; xformityEmpNo?: string; workState?: string; storeId?: string; payType?: string },
  ) {
    const emp = await this.prisma.employee.findUnique({ where: { id } });
    if (!emp) throw new NotFoundException('Employee not found.');
    this.auth.assertStoreAccess(user, emp.storeId);
    const data: any = {};
    if (dto.name !== undefined) {
      if (!dto.name.trim()) throw new BadRequestException('Name cannot be blank.');
      data.name = dto.name.trim();
    }
    if (dto.email !== undefined) {
      if (dto.email && !EMAIL_RE.test(dto.email.trim())) throw new BadRequestException('Email address is not valid.');
      data.email = dto.email.trim() || null;
    }
    if (dto.phone !== undefined) data.phone = dto.phone.trim() || null;
    if (dto.adpFileNo !== undefined) data.adpFileNo = dto.adpFileNo.trim() || null;
    if (dto.xformityEmpNo !== undefined) data.xformityEmpNo = dto.xformityEmpNo.trim() || null;
    if (dto.payType !== undefined) data.payType = dto.payType === 'SALARY' ? 'SALARY' : 'HOURLY';
    if (dto.workState !== undefined) {
      const ws = dto.workState.toUpperCase();
      if (!STATES.includes(ws)) throw new BadRequestException('Work state must be TX, OK or LA.');
      data.workState = ws;
    }
    if (dto.storeId !== undefined && dto.storeId !== emp.storeId) {
      this.auth.assertStoreAccess(user, dto.storeId);
      data.storeId = dto.storeId;
      await this.prisma.employeeJob.updateMany({ where: { employeeId: id }, data: { storeId: dto.storeId } });
    }
    const updated = await this.prisma.employee.update({ where: { id }, data });
    await this.log(user, id, 'UPDATE_EMPLOYEE', { name: emp.name, email: emp.email, phone: emp.phone, storeId: emp.storeId }, data);
    return this.get(user, updated.id);
  }

  async changeStatus(user: any, id: string, dto: { status: string; effectiveOn?: string; reason?: string }) {
    const emp = await this.prisma.employee.findUnique({ where: { id }, include: { onboardingTasks: true } });
    if (!emp) throw new NotFoundException('Employee not found.');
    this.auth.assertStoreAccess(user, emp.storeId);
    if (!EMPLOYEE_STATUSES.includes(dto.status as any)) {
      throw new BadRequestException(`Status must be one of ${EMPLOYEE_STATUSES.join(', ')}.`);
    }
    if (dto.status === emp.status) throw new BadRequestException(`Employee is already ${emp.status}.`);
    if (dto.status === 'TERMINATED' && !dto.reason?.trim()) {
      throw new BadRequestException('A reason is required when terminating an employee.');
    }
    if (dto.status === 'ACTIVE') {
      const open = emp.onboardingTasks.filter((t) => t.requiredBeforeSchedule && !t.completed);
      if (open.length) {
        throw new BadRequestException(
          `Finish ${open.length} required onboarding item(s) before activating (${open.map((t) => t.title).join(', ')}).`,
        );
      }
    }
    const effectiveOn = parseDate(dto.effectiveOn, 'Effective date') || new Date();
    await this.prisma.$transaction([
      this.prisma.employee.update({
        where: { id },
        data: { status: dto.status, terminatedOn: dto.status === 'TERMINATED' ? effectiveOn : null },
      }),
      this.prisma.employeeStatusHistory.create({
        data: { employeeId: id, fromStatus: emp.status, toStatus: dto.status, effectiveOn, reason: dto.reason?.trim() || null, changedById: user.id },
      }),
    ]);
    if (dto.status === 'TERMINATED') {
      // Remove future shifts for a terminated employee.
      await this.prisma.scheduleShift.deleteMany({ where: { employeeId: id, date: { gt: effectiveOn } } });
    }
    await this.log(user, id, 'CHANGE_EMPLOYEE_STATUS', { status: emp.status }, { status: dto.status, effectiveOn, reason: dto.reason });
    return this.get(user, id);
  }

  /** Add a job or change its pay rate; every change is kept in the rate history. */
  async setJobRate(user: any, id: string, dto: { jobCode: string; payRate: number; effectiveOn?: string; reason?: string }) {
    const emp = await this.prisma.employee.findUnique({ where: { id }, include: { jobs: true } });
    if (!emp) throw new NotFoundException('Employee not found.');
    this.auth.assertStoreAccess(user, emp.storeId);
    const title = await this.prisma.jobTitle.findUnique({ where: { code: dto.jobCode } });
    if (!title) throw new BadRequestException(`Unknown job code ${dto.jobCode}.`);
    const rate = round2(Number(dto.payRate));
    if (!(rate >= 0) || rate > 200) throw new BadRequestException('Pay rate must be between $0 and $200 per hour.');
    const minWage = title.tipped ? 2.13 : 7.25;
    if (rate < minWage) {
      throw new BadRequestException(`${title.name} must be paid at least $${minWage.toFixed(2)}/hour${title.tipped ? ' (tipped minimum)' : ''}.`);
    }
    const existing = emp.jobs.find((j) => j.jobCode === dto.jobCode);
    if (existing && existing.payRate === rate) throw new BadRequestException('That is already the current rate.');
    const effectiveOn = parseDate(dto.effectiveOn, 'Effective date') || new Date();
    await this.prisma.$transaction([
      this.prisma.employeeJob.upsert({
        where: { employeeId_jobCode: { employeeId: id, jobCode: dto.jobCode } },
        update: { payRate: rate, jobDesc: title.name, tipped: title.tipped },
        create: { employeeId: id, storeId: emp.storeId, jobCode: title.code, jobDesc: title.name, payRate: rate, tipped: title.tipped },
      }),
      this.prisma.employeeJobRateHistory.create({
        data: {
          employeeId: id,
          jobCode: title.code,
          oldRate: existing ? existing.payRate : null,
          newRate: rate,
          effectiveOn,
          reason: dto.reason?.trim() || (existing ? 'Rate change' : 'Job added'),
          changedById: user.id,
        },
      }),
    ]);
    await this.log(user, id, existing ? 'CHANGE_PAY_RATE' : 'ADD_JOB', { jobCode: dto.jobCode, rate: existing?.payRate }, { jobCode: dto.jobCode, rate, effectiveOn });
    return this.get(user, id);
  }

  async removeJob(user: any, id: string, jobCode: string) {
    const emp = await this.prisma.employee.findUnique({ where: { id }, include: { jobs: true } });
    if (!emp) throw new NotFoundException('Employee not found.');
    this.auth.assertStoreAccess(user, emp.storeId);
    const job = emp.jobs.find((j) => j.jobCode === jobCode);
    if (!job) throw new NotFoundException('Job not found on this employee.');
    if (emp.jobs.length === 1 && emp.payType === 'HOURLY') {
      throw new BadRequestException('An hourly employee needs at least one job.');
    }
    await this.prisma.employeeJob.delete({ where: { id: job.id } });
    await this.log(user, id, 'REMOVE_JOB', { jobCode, rate: job.payRate });
    return this.get(user, id);
  }

  /** Start a new weekly salary; the previous one is ended the day before. */
  async setWeeklySalary(user: any, id: string, dto: { amount: number; effectiveOn?: string; notes?: string }) {
    const emp = await this.prisma.employee.findUnique({ where: { id } });
    if (!emp) throw new NotFoundException('Employee not found.');
    this.auth.assertStoreAccess(user, emp.storeId);
    const amount = round2(Number(dto.amount));
    if (!(amount > 0) || amount > 20000) throw new BadRequestException('Weekly salary must be between $0 and $20,000.');
    const effectiveOn = parseDate(dto.effectiveOn, 'Effective date') || new Date();
    const current = await this.prisma.employeeWeeklySalary.findFirst({
      where: { employeeId: id, endedOn: null },
      orderBy: { effectiveOn: 'desc' },
    });
    if (current && effectiveOn <= current.effectiveOn) {
      throw new BadRequestException('The new salary must start after the current one.');
    }
    await this.prisma.$transaction([
      ...(current
        ? [this.prisma.employeeWeeklySalary.update({ where: { id: current.id }, data: { endedOn: new Date(effectiveOn.getTime() - 86400000) } })]
        : []),
      this.prisma.employeeWeeklySalary.create({
        data: { employeeId: id, amount, effectiveOn, notes: dto.notes?.trim() || null, createdById: user.id },
      }),
      this.prisma.employee.update({ where: { id }, data: { payType: 'SALARY' } }),
    ]);
    await this.log(user, id, 'SET_WEEKLY_SALARY', { amount: current?.amount }, { amount, effectiveOn });
    return this.get(user, id);
  }
}
