import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { calendarWeekStarting, dennysCalendar } from './dennys-calendar';

@Injectable()
export class MasterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  async listPublicStores() {
    return this.prisma.store.findMany({
      where: { status: 'ACTIVE' },
      include: {
        entity: {
          select: { id: true, legalName: true, state: true },
        },
        hours: { orderBy: { dayOfWeek: 'asc' } },
      },
      orderBy: { storeNo: 'asc' },
    });
  }

  async listEntities(user: any) {
    return this.prisma.entity.findMany({
      include: {
        stores: {
          orderBy: { storeNo: 'asc' },
        },
      },
      orderBy: { legalName: 'asc' },
    });
  }

  async createOrUpdateEntity(
    user: any,
    dto: {
      id?: string;
      legalName: string;
      state: string;
      adpCompanyCode: string;
      einLast4?: string;
      bankAccounts?: string;
      status?: string;
    },
  ) {
    if (user.primaryRole !== Role.OWNER && user.primaryRole !== Role.DIR_OPS) {
      throw new ForbiddenException('Only Owner or Director of Operations can edit entities.');
    }

    if (dto.id) {
      const old = await this.prisma.entity.findUnique({ where: { id: dto.id } });
      const updated = await this.prisma.entity.update({
        where: { id: dto.id },
        data: {
          legalName: dto.legalName,
          state: dto.state,
          adpCompanyCode: dto.adpCompanyCode,
          einLast4: dto.einLast4,
          bankAccounts: dto.bankAccounts,
          status: dto.status || 'ACTIVE',
        },
      });
      await this.audit.log({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.primaryRole,
        objectType: 'ENTITY',
        objectId: updated.id,
        action: 'UPDATE_ENTITY',
        oldValue: old,
        newValue: updated,
      });
      return updated;
    }

    const created = await this.prisma.entity.create({
      data: {
        legalName: dto.legalName,
        state: dto.state,
        adpCompanyCode: dto.adpCompanyCode,
        einLast4: dto.einLast4,
        bankAccounts: dto.bankAccounts,
        status: dto.status || 'ACTIVE',
      },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'ENTITY',
      objectId: created.id,
      action: 'CREATE_ENTITY',
      newValue: created,
    });
    return created;
  }

  async listStores(user: any) {
    const visible = this.auth.getVisibleStoreIds(user);
    return this.prisma.store.findMany({
      where: visible === 'ALL' ? {} : { id: { in: visible } },
      include: {
        entity: true,
        userRoles: {
          include: {
            user: {
              select: { id: true, name: true, email: true, primaryRole: true },
            },
          },
        },
      },
      orderBy: { storeNo: 'asc' },
    });
  }

  async createOrUpdateStore(
    user: any,
    dto: {
      id?: string;
      storeNo: string;
      dennysRestaurantNo: string;
      name: string;
      city: string;
      state: string;
      address: string;
      phone: string;
      email: string;
      hiringEmail?: string;
      gmName?: string;
      secondaryContact?: string;
      entityId: string;
      openedOn?: string;
      targetLaborPct?: number;
      targetFoodPct?: number;
      notes?: string;
      status?: string;
    },
  ) {
    if (user.primaryRole !== Role.OWNER && user.primaryRole !== Role.DIR_OPS) {
      throw new ForbiddenException('Only Owner or Director of Operations can edit store master records.');
    }

    if (dto.id) {
      const old = await this.prisma.store.findUnique({ where: { id: dto.id } });
      const updated = await this.prisma.store.update({
        where: { id: dto.id },
        data: {
          storeNo: dto.storeNo,
          dennysRestaurantNo: dto.dennysRestaurantNo,
          name: dto.name,
          city: dto.city,
          state: dto.state,
          address: dto.address,
          phone: dto.phone,
          email: dto.email,
          hiringEmail: dto.hiringEmail,
          gmName: dto.gmName,
          secondaryContact: dto.secondaryContact,
          entityId: dto.entityId,
          openedOn: dto.openedOn ? new Date(dto.openedOn) : undefined,
          targetLaborPct: dto.targetLaborPct ?? 28.0,
          targetFoodPct: dto.targetFoodPct ?? 27.0,
          notes: dto.notes,
          status: dto.status || 'ACTIVE',
        },
        include: { entity: true },
      });
      await this.audit.log({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.primaryRole,
        objectType: 'STORE',
        objectId: updated.id,
        action: 'UPDATE_STORE',
        oldValue: old,
        newValue: updated,
      });
      return updated;
    }

    const created = await this.prisma.store.create({
      data: {
        storeNo: dto.storeNo,
        dennysRestaurantNo: dto.dennysRestaurantNo,
        name: dto.name,
        city: dto.city,
        state: dto.state,
        address: dto.address,
        phone: dto.phone,
        email: dto.email,
        hiringEmail: dto.hiringEmail,
        gmName: dto.gmName,
        secondaryContact: dto.secondaryContact,
        entityId: dto.entityId,
        openedOn: dto.openedOn ? new Date(dto.openedOn) : null,
        targetLaborPct: dto.targetLaborPct ?? 28.0,
        targetFoodPct: dto.targetFoodPct ?? 27.0,
        notes: dto.notes,
        status: dto.status || 'ACTIVE',
      },
      include: { entity: true },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'STORE',
      objectId: created.id,
      action: 'CREATE_STORE',
      newValue: created,
    });
    return created;
  }

  // FR-1.04: Generate Denny's calendar for a given year
  // Week runs Thursday 7:00 AM to next Thursday 7:00 AM. Week 1 is the week containing
  // Jan 1 (2026: 01-01-2026; 2027: 12-31-2026), so years follow on without a gap.
  // Weeks are matched by start date: a week already saved under another number is
  // renumbered in place, keeping its id and everything recorded against it.
  async generateCalendarForYear(year: number, actor?: any) {
    const target = dennysCalendar(year);
    const weeks = await this.prisma.$transaction(
      async (tx) => {
        // Two screens can open a new year at once; let the first finish.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('dennys-calendar'))`;

        const saved = await tx.dennysWeek.findMany({
          where: { OR: [{ year: { gte: year } }, { startsAt: { gte: target[0].startsAt } }] },
        });
        const moves = saved
          .map((row) => ({ row, to: calendarWeekStarting(row.startsAt) }))
          .filter(({ row, to }) => to && (to.year !== row.year || to.weekNo !== row.weekNo));
        // Park the numbers first so (year, weekNo) stays unique while they shift.
        for (const [i, { row }] of moves.entries()) {
          await tx.dennysWeek.update({ where: { id: row.id }, data: { weekNo: -(i + 1) } });
        }
        for (const { row, to } of moves) {
          await tx.dennysWeek.update({ where: { id: row.id }, data: to! });
        }
        for (const w of target) {
          await tx.dennysWeek.upsert({
            where: { year_weekNo: { year, weekNo: w.weekNo } },
            update: w,
            create: w,
          });
        }
        return tx.dennysWeek.findMany({ where: { year }, orderBy: { weekNo: 'asc' } });
      },
      { timeout: 30000 },
    );

    if (actor) {
      await this.audit.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.primaryRole,
        objectType: 'DENNYS_CALENDAR',
        objectId: String(year),
        action: 'GENERATE_CALENDAR',
        newValue: { year, weeksGenerated: weeks.length },
      });
    }

    return weeks;
  }

  async listWeeks(year = 2026) {
    let weeks = await this.prisma.dennysWeek.findMany({
      where: { year },
      orderBy: { weekNo: 'asc' },
    });
    // Missing, incomplete, or numbered under the old first-Thursday rule.
    const target = dennysCalendar(year);
    if (weeks.length !== target.length || weeks[0].startsAt.getTime() !== target[0].startsAt.getTime()) {
      weeks = await this.generateCalendarForYear(year);
    }
    return weeks;
  }

  async listNatures() {
    const [paidOutNatures, paidInNatures] = await Promise.all([
      this.prisma.paidOutNature.findMany({
        where: { active: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.paidInNature.findMany({
        where: { active: true },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);
    return { paidOutNatures, paidInNatures };
  }
}

