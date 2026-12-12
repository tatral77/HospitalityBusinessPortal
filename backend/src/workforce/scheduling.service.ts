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
import { NotificationsService } from '../notifications/notifications.service';
import { readCsv } from '../invoices/invoice-parser';
import { BudgetsService } from '../budgets/budgets.service';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const SHIFT_TYPES = ['AM_6_TO_6', 'PM_6_TO_6', 'CUSTOM'];
export const STATIONS = ['FOH_SERVER', 'FOH_HOST', 'BOH_COOK', 'BOH_DISH', 'SHIFT_COORD'];

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function hoursBetween(start: string, end: string) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60; // overnight shift
  return round2(mins / 60);
}

export interface ShiftInput {
  employeeId: string;
  date: string;
  shiftType?: string;
  station?: string;
  jobCode?: string;
  startTime?: string;
  endTime?: string;
  scheduledHours?: number;
  notes?: string;
}

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly notifications: NotificationsService,
    private readonly budgets: BudgetsService,
  ) {}

  private async weekOrThrow(weekId: string) {
    const week = await this.prisma.dennysWeek.findUnique({ where: { id: weekId } });
    if (!week) throw new NotFoundException('Week not found.');
    return week;
  }

  private async scheduleWeek(storeId: string, weekId: string) {
    return this.prisma.scheduleWeek.upsert({
      where: { storeId_weekId: { storeId, weekId } },
      update: {},
      create: { storeId, weekId, status: 'DRAFT' },
    });
  }

  private assertDraft(sw: { status: string }) {
    if (sw.status === 'PUBLISHED') {
      throw new BadRequestException('This schedule is published. Unpublish it before making changes.');
    }
  }

  async getWeek(user: any, storeId: string, weekId: string) {
    this.auth.assertStoreAccess(user, storeId);
    const week = await this.weekOrThrow(weekId);
    const [sw, shifts, employees, hours] = await Promise.all([
      this.scheduleWeek(storeId, weekId),
      this.prisma.scheduleShift.findMany({
        where: { storeId, weekId },
        include: { employee: { select: { id: true, name: true, status: true } } },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }, { shiftType: 'asc' }],
      }),
      this.prisma.employee.findMany({
        where: { storeId, status: { in: ['ACTIVE', 'ONBOARDING', 'LEAVE'] } },
        include: {
          jobs: true,
          onboardingTasks: { where: { requiredBeforeSchedule: true, completed: false }, select: { id: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.storeHours.findMany({ where: { storeId }, orderBy: { dayOfWeek: 'asc' } }),
    ]);
    const store = await this.prisma.store.findUnique({ where: { id: storeId }, select: { id: true, storeNo: true, city: true, targetLaborPct: true } });
    const recap = await this.prisma.weeklyRecap.findUnique({ where: { storeId_weekId: { storeId, weekId } } });

    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(week.startsAt.getTime() + i * 86400000);
      return d.toISOString().slice(0, 10);
    });
    const totals = { hours: 0, laborCost: 0, shifts: shifts.length };
    const byDay: Record<string, { hours: number; laborCost: number; shifts: number }> = {};
    const byEmployee: Record<string, { hours: number; laborCost: number }> = {};
    for (const s of shifts) {
      const day = s.date.toISOString().slice(0, 10);
      byDay[day] = byDay[day] || { hours: 0, laborCost: 0, shifts: 0 };
      byDay[day].hours = round2(byDay[day].hours + s.scheduledHours);
      byDay[day].laborCost = round2(byDay[day].laborCost + s.laborCost);
      byDay[day].shifts++;
      byEmployee[s.employeeId] = byEmployee[s.employeeId] || { hours: 0, laborCost: 0 };
      byEmployee[s.employeeId].hours = round2(byEmployee[s.employeeId].hours + s.scheduledHours);
      byEmployee[s.employeeId].laborCost = round2(byEmployee[s.employeeId].laborCost + s.laborCost);
      totals.hours = round2(totals.hours + s.scheduledHours);
      totals.laborCost = round2(totals.laborCost + s.laborCost);
    }
    const overtime = Object.entries(byEmployee)
      .filter(([, v]) => v.hours > 40)
      .map(([employeeId, v]) => ({ employeeId, name: employees.find((e) => e.id === employeeId)?.name, hours: v.hours }));
    const netSale = recap?.netSale || 0;
    // The week's labor budget set by the Owner / Director (projected sales x labor %), if any.
    const budget = await this.budgets.laborStatus(storeId, weekId, totals.laborCost);

    return {
      budget,
      store,
      week,
      schedule: sw,
      days,
      hours,
      shifts,
      employees: employees.map((e) => ({
        id: e.id,
        name: e.name,
        status: e.status,
        jobs: e.jobs,
        blockedReason: e.onboardingTasks.length ? `${e.onboardingTasks.length} required onboarding item(s) open` : null,
      })),
      totals: {
        ...totals,
        projectedLaborPct: netSale > 0 ? round2((totals.laborCost / netSale) * 100) : null,
        targetLaborPct: store?.targetLaborPct,
      },
      byDay,
      byEmployee,
      overtime,
    };
  }

  /** Validate and price a shift; returns data ready for create/update. */
  private async buildShift(storeId: string, week: any, input: ShiftInput) {
    const emp = await this.prisma.employee.findUnique({
      where: { id: input.employeeId },
      include: { jobs: true, onboardingTasks: true },
    });
    if (!emp) throw new NotFoundException('Employee not found.');
    if (emp.storeId !== storeId) throw new BadRequestException(`${emp.name} does not work at this store.`);
    if (emp.status === 'TERMINATED') throw new BadRequestException(`${emp.name} is terminated.`);
    const open = emp.onboardingTasks.filter((t) => t.requiredBeforeSchedule && !t.completed);
    if (open.length) {
      throw new BadRequestException(`Cannot schedule ${emp.name}: ${open.length} required onboarding item(s) are incomplete.`);
    }
    const date = new Date(String(input.date).slice(0, 10) + 'T12:00:00.000Z');
    if (isNaN(date.getTime())) throw new BadRequestException('Shift date is not valid.');
    const weekStart = new Date(week.startsAt.toISOString().slice(0, 10) + 'T00:00:00.000Z');
    const weekEnd = new Date(week.endsAt.toISOString().slice(0, 10) + 'T00:00:00.000Z');
    if (date < weekStart || date >= weekEnd) {
      throw new BadRequestException(`Shift date ${input.date} is outside ${week.label}.`);
    }
    const shiftType = input.shiftType || (input.startTime ? 'CUSTOM' : 'AM_6_TO_6');
    if (!SHIFT_TYPES.includes(shiftType)) throw new BadRequestException(`Shift type must be one of ${SHIFT_TYPES.join(', ')}.`);
    const station = input.station || 'FOH_SERVER';
    if (!STATIONS.includes(station)) throw new BadRequestException(`Station must be one of ${STATIONS.join(', ')}.`);

    let startTime = input.startTime || null;
    let endTime = input.endTime || null;
    if (shiftType === 'AM_6_TO_6') {
      startTime = startTime || '06:00';
      endTime = endTime || '18:00';
    } else if (shiftType === 'PM_6_TO_6') {
      startTime = startTime || '18:00';
      endTime = endTime || '06:00';
    }
    if (!startTime || !endTime || !TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
      throw new BadRequestException('Start and end times must be HH:MM (24-hour).');
    }
    const hours =
      input.scheduledHours !== undefined && input.scheduledHours !== null
        ? round2(Number(input.scheduledHours))
        : hoursBetween(startTime, endTime);
    if (!(hours > 0) || hours > 16) throw new BadRequestException('A shift must be between 0 and 16 hours.');

    const job = input.jobCode ? emp.jobs.find((j) => j.jobCode === input.jobCode) : emp.jobs[0];
    if (input.jobCode && !job) throw new BadRequestException(`${emp.name} does not hold job ${input.jobCode}.`);
    let rate = job?.payRate ?? 0;
    if (!job) {
      const salary = await this.prisma.employeeWeeklySalary.findFirst({ where: { employeeId: emp.id, endedOn: null } });
      rate = salary ? round2(salary.amount / 40) : 0;
    }
    return {
      emp,
      data: {
        storeId,
        weekId: week.id,
        employeeId: emp.id,
        date,
        shiftType,
        station,
        startTime,
        endTime,
        jobCode: job?.jobCode || null,
        scheduledHours: hours,
        hourlyRate: rate,
        laborCost: round2(hours * rate),
        notes: input.notes?.trim() || null,
      },
    };
  }

  private async assertNoOverlap(employeeId: string, date: Date, ignoreId?: string) {
    const sameDay = await this.prisma.scheduleShift.findMany({
      where: { employeeId, date, ...(ignoreId ? { id: { not: ignoreId } } : {}) },
    });
    if (sameDay.length) throw new BadRequestException('This employee already has a shift on that day.');
  }

  async addShift(user: any, storeId: string, weekId: string, input: ShiftInput) {
    this.auth.assertStoreAccess(user, storeId);
    const week = await this.weekOrThrow(weekId);
    this.assertDraft(await this.scheduleWeek(storeId, weekId));
    const { data } = await this.buildShift(storeId, week, input);
    await this.assertNoOverlap(data.employeeId, data.date);
    const created = await this.prisma.scheduleShift.create({ data });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SCHEDULE_SHIFT',
      objectId: created.id,
      action: 'ADD_SHIFT',
      newValue: data,
    });
    return this.getWeek(user, storeId, weekId);
  }

  async updateShift(user: any, shiftId: string, input: Partial<ShiftInput>) {
    const shift = await this.prisma.scheduleShift.findUnique({ where: { id: shiftId } });
    if (!shift) throw new NotFoundException('Shift not found.');
    this.auth.assertStoreAccess(user, shift.storeId);
    const week = await this.weekOrThrow(shift.weekId);
    this.assertDraft(await this.scheduleWeek(shift.storeId, shift.weekId));
    const merged: ShiftInput = {
      employeeId: input.employeeId || shift.employeeId,
      date: input.date || shift.date.toISOString().slice(0, 10),
      shiftType: input.shiftType || shift.shiftType,
      station: input.station || shift.station,
      jobCode: input.jobCode !== undefined ? input.jobCode : shift.jobCode || undefined,
      startTime: input.startTime !== undefined ? input.startTime : shift.startTime || undefined,
      endTime: input.endTime !== undefined ? input.endTime : shift.endTime || undefined,
      scheduledHours: input.scheduledHours !== undefined ? input.scheduledHours : input.startTime || input.endTime ? undefined : shift.scheduledHours,
      notes: input.notes !== undefined ? input.notes : shift.notes || undefined,
    };
    const { data } = await this.buildShift(shift.storeId, week, merged);
    await this.assertNoOverlap(data.employeeId, data.date, shiftId);
    await this.prisma.scheduleShift.update({ where: { id: shiftId }, data });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SCHEDULE_SHIFT',
      objectId: shiftId,
      action: 'UPDATE_SHIFT',
      oldValue: shift,
      newValue: data,
    });
    return this.getWeek(user, shift.storeId, shift.weekId);
  }

  async deleteShift(user: any, shiftId: string) {
    const shift = await this.prisma.scheduleShift.findUnique({ where: { id: shiftId } });
    if (!shift) throw new NotFoundException('Shift not found.');
    this.auth.assertStoreAccess(user, shift.storeId);
    this.assertDraft(await this.scheduleWeek(shift.storeId, shift.weekId));
    await this.prisma.scheduleShift.delete({ where: { id: shiftId } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SCHEDULE_SHIFT',
      objectId: shiftId,
      action: 'DELETE_SHIFT',
      oldValue: shift,
    });
    return this.getWeek(user, shift.storeId, shift.weekId);
  }

  async publish(user: any, storeId: string, weekId: string, notes?: string) {
    this.auth.assertStoreAccess(user, storeId);
    const week = await this.weekOrThrow(weekId);
    const sw = await this.scheduleWeek(storeId, weekId);
    if (sw.status === 'PUBLISHED') throw new BadRequestException('This schedule is already published.');
    const count = await this.prisma.scheduleShift.count({ where: { storeId, weekId } });
    if (count === 0) throw new BadRequestException('Add at least one shift before publishing.');
    const budget = await this.budgets.laborStatus(storeId, weekId);
    if (budget.needsApproval) {
      throw new BadRequestException(
        `Scheduled labor $${budget.scheduledLabor.toFixed(2)} is over the ${budget.approvedLimit ? 'approved' : 'budgeted'} $${(budget.allowedLabor as number).toFixed(2)}. ` +
          (budget.pendingApproval
            ? 'Your approval request is waiting for the Owner or Director of Operations.'
            : 'Request approval from the Owner or Director of Operations, or reduce the schedule.'),
      );
    }
    await this.prisma.scheduleWeek.update({
      where: { id: sw.id },
      data: { status: 'PUBLISHED', publishedAt: new Date(), publishedById: user.id, notes: notes?.trim() || sw.notes },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SCHEDULE_WEEK',
      objectId: sw.id,
      action: 'PUBLISH_SCHEDULE',
      newValue: { storeId, weekId, shifts: count },
    });
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    await this.notifications.notifyRoles(
      [Role.GM, Role.MUM, Role.SHIFT_MGR, Role.DIR_OPS],
      storeId,
      {
        type: 'SCHEDULE_PUBLISHED',
        title: `Schedule published: #${store?.storeNo} ${week.label}`,
        body: `${user.name} published the ${week.label} schedule for #${store?.storeNo} (${count} shifts).`,
        link: '/portal?tab=WORKFORCE',
      },
      { excludeUserId: user.id },
    );
    return this.getWeek(user, storeId, weekId);
  }

  async unpublish(user: any, storeId: string, weekId: string, reason: string) {
    this.auth.assertStoreAccess(user, storeId);
    const sw = await this.scheduleWeek(storeId, weekId);
    if (sw.status !== 'PUBLISHED') throw new BadRequestException('This schedule is not published.');
    if (!reason?.trim()) throw new BadRequestException('A reason is required to unpublish a schedule.');
    await this.prisma.scheduleWeek.update({ where: { id: sw.id }, data: { status: 'DRAFT', notes: `Unpublished: ${reason.trim()}` } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SCHEDULE_WEEK',
      objectId: sw.id,
      action: 'UNPUBLISH_SCHEDULE',
      newValue: { reason: reason.trim() },
    });
    return this.getWeek(user, storeId, weekId);
  }

  /** Copy the previous week's shifts (same weekday) into this draft week. */
  async copyPreviousWeek(user: any, storeId: string, weekId: string) {
    this.auth.assertStoreAccess(user, storeId);
    const week = await this.weekOrThrow(weekId);
    this.assertDraft(await this.scheduleWeek(storeId, weekId));
    const prev = await this.prisma.dennysWeek.findFirst({ where: { endsAt: { lte: week.startsAt } }, orderBy: { startsAt: 'desc' } });
    if (!prev) throw new BadRequestException('There is no previous week to copy.');
    const prevShifts = await this.prisma.scheduleShift.findMany({ where: { storeId, weekId: prev.id } });
    if (!prevShifts.length) throw new BadRequestException(`${prev.label} has no shifts to copy.`);
    const existing = await this.prisma.scheduleShift.count({ where: { storeId, weekId } });
    if (existing) throw new BadRequestException('This week already has shifts. Clear them before copying.');
    const offset = week.startsAt.getTime() - prev.startsAt.getTime();
    let copied = 0;
    const skipped: string[] = [];
    for (const s of prevShifts) {
      try {
        const { data } = await this.buildShift(storeId, week, {
          employeeId: s.employeeId,
          date: new Date(s.date.getTime() + offset).toISOString().slice(0, 10),
          shiftType: s.shiftType,
          station: s.station,
          jobCode: s.jobCode || undefined,
          startTime: s.startTime || undefined,
          endTime: s.endTime || undefined,
          scheduledHours: s.scheduledHours,
          notes: s.notes || undefined,
        });
        await this.prisma.scheduleShift.create({ data });
        copied++;
      } catch (e: any) {
        skipped.push(e?.message || 'skipped');
      }
    }
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SCHEDULE_WEEK',
      objectId: weekId,
      action: 'COPY_PREVIOUS_WEEK',
      newValue: { storeId, fromWeekId: prev.id, copied, skipped: skipped.length },
    });
    return { ...(await this.getWeek(user, storeId, weekId)), copied, skipped };
  }

  /**
   * Import shifts from CSV text with a header row:
   *   employee (name or corporate ID), date (YYYY-MM-DD or MM/DD/YYYY),
   *   start (HH:MM), end (HH:MM), station, jobCode, notes
   * Rows that fail validation are reported, valid rows are added.
   */
  async importCsv(user: any, storeId: string, weekId: string, csv: string) {
    this.auth.assertStoreAccess(user, storeId);
    const week = await this.weekOrThrow(weekId);
    this.assertDraft(await this.scheduleWeek(storeId, weekId));
    const rows = readCsv(csv || '');
    if (rows.length < 2) throw new BadRequestException('The CSV needs a header row and at least one shift.');
    const header = rows[0].map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
    const idx = (names: string[]) => header.findIndex((h) => names.includes(h));
    const c = {
      employee: idx(['employee', 'employeename', 'name', 'corporateid', 'empid']),
      date: idx(['date', 'shiftdate']),
      start: idx(['start', 'starttime', 'in']),
      end: idx(['end', 'endtime', 'out']),
      station: idx(['station', 'position']),
      jobCode: idx(['jobcode', 'job']),
      notes: idx(['notes', 'note']),
    };
    if (c.employee < 0 || c.date < 0) throw new BadRequestException('The CSV needs "employee" and "date" columns.');
    const employees = await this.prisma.employee.findMany({ where: { storeId } });
    const results: { row: number; ok: boolean; message: string }[] = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const who = (r[c.employee] || '').trim();
      const emp =
        employees.find((e) => e.corporateId.toLowerCase() === who.toLowerCase()) ||
        employees.find((e) => e.name.toLowerCase() === who.toLowerCase());
      if (!emp) {
        results.push({ row: i + 1, ok: false, message: `Employee "${who}" not found at this store.` });
        continue;
      }
      let date = (r[c.date] || '').trim();
      const mdY = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (mdY) date = `${mdY[3]}-${mdY[1].padStart(2, '0')}-${mdY[2].padStart(2, '0')}`;
      try {
        const { data } = await this.buildShift(storeId, week, {
          employeeId: emp.id,
          date,
          startTime: c.start >= 0 ? (r[c.start] || '').trim() || undefined : undefined,
          endTime: c.end >= 0 ? (r[c.end] || '').trim() || undefined : undefined,
          shiftType: c.start >= 0 && (r[c.start] || '').trim() ? 'CUSTOM' : 'AM_6_TO_6',
          station: c.station >= 0 ? (r[c.station] || '').trim().toUpperCase() || undefined : undefined,
          jobCode: c.jobCode >= 0 ? (r[c.jobCode] || '').trim() || undefined : undefined,
          notes: c.notes >= 0 ? r[c.notes] : undefined,
        });
        await this.assertNoOverlap(data.employeeId, data.date);
        await this.prisma.scheduleShift.create({ data });
        results.push({ row: i + 1, ok: true, message: `${emp.name} ${date} added.` });
      } catch (e: any) {
        results.push({ row: i + 1, ok: false, message: e?.message || 'Invalid row.' });
      }
    }
    const added = results.filter((x) => x.ok).length;
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SCHEDULE_WEEK',
      objectId: weekId,
      action: 'IMPORT_SCHEDULE_CSV',
      newValue: { storeId, added, failed: results.length - added },
    });
    return { added, failed: results.length - added, results, schedule: await this.getWeek(user, storeId, weekId) };
  }

  async assertCanEditLegacy(storeId: string, weekId: string) {
    const sw = await this.prisma.scheduleWeek.findUnique({ where: { storeId_weekId: { storeId, weekId } } });
    if (sw?.status === 'PUBLISHED') {
      throw new ForbiddenException('This schedule is published. Unpublish it before making changes.');
    }
  }
}
