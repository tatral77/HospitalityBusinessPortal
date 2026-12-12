import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';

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
  // Week runs Thursday 7:00 AM to next Thursday 7:00 AM. Week 1 starts on the first
  // Thursday on/after Jan 1 of the year (Jan 1, 2026 is itself a Thursday, so Week 1
  // of 2026 runs 01/01/2026 to 01/08/2026).
  async generateCalendarForYear(year: number, actor?: any) {
    const jan1 = new Date(`${year}-01-01T07:00:00.000-06:00`);
    const dayOfWeek = jan1.getUTCDay(); // 0=Sun ... 4=Thu
    const daysUntilThursday = (4 - dayOfWeek + 7) % 7;
    const week1Start = new Date(jan1.getTime() + daysUntilThursday * 24 * 60 * 60 * 1000);
    const week1End = new Date(week1Start.getTime() + 7 * 24 * 60 * 60 * 1000);

    const weeks = [];
    for (let w = 1; w <= 52; w++) {
      const startsAt = new Date(week1Start.getTime() + (w - 1) * 7 * 24 * 60 * 60 * 1000);
      const endsAt = new Date(startsAt.getTime() + 7 * 24 * 60 * 60 * 1000);
      const periodNo = Math.min(13, Math.ceil(w / 4));
      const midPoint = new Date(startsAt.getTime() + 3.5 * 24 * 60 * 60 * 1000);
      const month = midPoint.getUTCMonth() + 1;
      const toMMDDYYYY = (d: Date) =>
        `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}-${d.getUTCFullYear()}`;
      const startStr = toMMDDYYYY(startsAt);
      const endStr = toMMDDYYYY(endsAt);
      const label = `W${String(w).padStart(2, '0')} (${startStr} 07:00 to ${endStr} 07:00)`;

      const upserted = await this.prisma.dennysWeek.upsert({
        where: {
          year_weekNo: { year, weekNo: w },
        },
        update: {
          startsAt,
          endsAt,
          periodNo,
          month,
          label,
        },
        create: {
          year,
          weekNo: w,
          startsAt,
          endsAt,
          periodNo,
          month,
          label,
        },
      });
      weeks.push(upserted);
    }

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
    if (weeks.length === 0) {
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

