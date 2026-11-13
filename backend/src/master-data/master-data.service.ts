import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function clean(v: any): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s.length ? s : null;
}

@Injectable()
export class MasterDataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  private log(actor: any, objectType: string, objectId: string, action: string, oldValue?: any, newValue?: any) {
    return this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType,
      objectId,
      action,
      oldValue,
      newValue,
    });
  }

  // ---------------------------------------------------------------- Vendors
  listVendors(includeInactive = false) {
    return this.prisma.vendor.findMany({
      where: includeInactive ? {} : { active: true },
      include: { accounts: { include: { store: { select: { id: true, storeNo: true, city: true } } } } },
      orderBy: { name: 'asc' },
    });
  }

  async saveVendor(actor: any, dto: any, id?: string) {
    const name = clean(dto.name);
    if (!id && !name) throw new BadRequestException('Vendor name is required.');
    const data: any = {
      ...(name ? { name } : {}),
      type: clean(dto.type) || undefined,
      contactName: dto.contactName !== undefined ? clean(dto.contactName) : undefined,
      phone: dto.phone !== undefined ? clean(dto.phone) : undefined,
      email: dto.email !== undefined ? clean(dto.email) : undefined,
      address: dto.address !== undefined ? clean(dto.address) : undefined,
      termsDays: dto.termsDays !== undefined ? Math.max(0, Math.round(Number(dto.termsDays) || 0)) : undefined,
      defaultGlCode: dto.defaultGlCode !== undefined ? clean(dto.defaultGlCode) : undefined,
      active: dto.active !== undefined ? !!dto.active : undefined,
    };
    try {
      if (id) {
        const before = await this.prisma.vendor.findUnique({ where: { id } });
        if (!before) throw new NotFoundException('Vendor not found.');
        const updated = await this.prisma.vendor.update({ where: { id }, data });
        await this.log(actor, 'VENDOR', id, 'UPDATE_VENDOR', before, updated);
        return updated;
      }
      const created = await this.prisma.vendor.create({ data });
      await this.log(actor, 'VENDOR', created.id, 'CREATE_VENDOR', undefined, created);
      return created;
    } catch (e: any) {
      if (e?.code === 'P2002') throw new BadRequestException(`A vendor named "${name}" already exists.`);
      throw e;
    }
  }

  async addVendorAccount(actor: any, vendorId: string, dto: { accountNo: string; storeId?: string; notes?: string }) {
    const accountNo = clean(dto.accountNo);
    if (!accountNo) throw new BadRequestException('Account number is required.');
    const vendor = await this.prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundException('Vendor not found.');
    try {
      const created = await this.prisma.vendorAccount.create({
        data: { vendorId, accountNo, storeId: clean(dto.storeId), notes: clean(dto.notes) },
        include: { store: { select: { id: true, storeNo: true, city: true } } },
      });
      await this.log(actor, 'VENDOR_ACCOUNT', created.id, 'CREATE_VENDOR_ACCOUNT', undefined, created);
      return created;
    } catch (e: any) {
      if (e?.code === 'P2002') throw new BadRequestException('That account number already exists for this vendor.');
      throw e;
    }
  }

  async removeVendorAccount(actor: any, accountId: string) {
    const acct = await this.prisma.vendorAccount.findUnique({ where: { id: accountId } });
    if (!acct) throw new NotFoundException('Vendor account not found.');
    await this.prisma.vendorAccount.delete({ where: { id: accountId } });
    await this.log(actor, 'VENDOR_ACCOUNT', accountId, 'DELETE_VENDOR_ACCOUNT', acct);
    return { deleted: true };
  }

  // ------------------------------------------------------------ GL accounts
  listGlAccounts(includeInactive = false) {
    return this.prisma.glAccount.findMany({
      where: includeInactive ? {} : { active: true },
      orderBy: { code: 'asc' },
    });
  }

  async saveGlAccount(actor: any, dto: any, id?: string) {
    const code = clean(dto.code);
    const name = clean(dto.name);
    if (!id && (!code || !name)) throw new BadRequestException('GL code and name are required.');
    const data: any = {
      ...(code ? { code } : {}),
      ...(name ? { name } : {}),
      section: dto.section !== undefined ? clean(dto.section) || 'Other Operating' : id ? undefined : 'Other Operating',
      isOperating: dto.isOperating !== undefined ? !!dto.isOperating : undefined,
      active: dto.active !== undefined ? !!dto.active : undefined,
    };
    try {
      if (id) {
        const before = await this.prisma.glAccount.findUnique({ where: { id } });
        if (!before) throw new NotFoundException('GL account not found.');
        const updated = await this.prisma.glAccount.update({ where: { id }, data });
        await this.log(actor, 'GL_ACCOUNT', id, 'UPDATE_GL_ACCOUNT', before, updated);
        return updated;
      }
      const created = await this.prisma.glAccount.create({ data });
      await this.log(actor, 'GL_ACCOUNT', created.id, 'CREATE_GL_ACCOUNT', undefined, created);
      return created;
    } catch (e: any) {
      if (e?.code === 'P2002') throw new BadRequestException(`GL code ${code} already exists.`);
      throw e;
    }
  }

  // ----------------------------------------------------- Expense categories
  listCategories(includeInactive = false) {
    return this.prisma.expenseCategory.findMany({
      where: includeInactive ? {} : { active: true },
      include: { glAccount: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async saveCategory(actor: any, dto: any, id?: string) {
    const name = clean(dto.name);
    if (!id && !name) throw new BadRequestException('Category name is required.');
    const data: any = {
      ...(name ? { name } : {}),
      glAccountId: dto.glAccountId !== undefined ? clean(dto.glAccountId) : undefined,
      active: dto.active !== undefined ? !!dto.active : undefined,
      sortOrder: dto.sortOrder !== undefined ? Number(dto.sortOrder) || 0 : undefined,
    };
    try {
      if (id) {
        const updated = await this.prisma.expenseCategory.update({ where: { id }, data, include: { glAccount: true } });
        await this.log(actor, 'EXPENSE_CATEGORY', id, 'UPDATE_EXPENSE_CATEGORY', undefined, updated);
        return updated;
      }
      const created = await this.prisma.expenseCategory.create({ data, include: { glAccount: true } });
      await this.log(actor, 'EXPENSE_CATEGORY', created.id, 'CREATE_EXPENSE_CATEGORY', undefined, created);
      return created;
    } catch (e: any) {
      if (e?.code === 'P2002') throw new BadRequestException(`Category "${name}" already exists.`);
      if (e?.code === 'P2025') throw new NotFoundException('Category not found.');
      throw e;
    }
  }

  // -------------------------------------------------- Paid-out / in natures
  async listNatures(includeInactive = true) {
    const where = includeInactive ? {} : { active: true };
    const [paidOutNatures, paidInNatures] = await Promise.all([
      this.prisma.paidOutNature.findMany({ where, orderBy: { sortOrder: 'asc' } }),
      this.prisma.paidInNature.findMany({ where, orderBy: { sortOrder: 'asc' } }),
    ]);
    return { paidOutNatures, paidInNatures };
  }

  async saveNature(actor: any, kind: 'paid-out' | 'paid-in', dto: any, id?: string) {
    const name = clean(dto.name);
    const code = clean(dto.code)?.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!id && (!name || !code)) throw new BadRequestException('Name and code are required.');
    const common: any = {
      ...(name ? { name } : {}),
      ...(code ? { code } : {}),
      affectsFoodCost: dto.affectsFoodCost !== undefined ? !!dto.affectsFoodCost : undefined,
      active: dto.active !== undefined ? !!dto.active : undefined,
      sortOrder: dto.sortOrder !== undefined ? Number(dto.sortOrder) || 0 : undefined,
    };
    try {
      if (kind === 'paid-out') {
        const data = {
          ...common,
          affectsLabor: dto.affectsLabor !== undefined ? !!dto.affectsLabor : undefined,
          requiresEmp: dto.requiresEmp !== undefined ? !!dto.requiresEmp : undefined,
        };
        const saved = id
          ? await this.prisma.paidOutNature.update({ where: { id }, data })
          : await this.prisma.paidOutNature.create({ data });
        await this.log(actor, 'PAID_OUT_NATURE', saved.id, id ? 'UPDATE_NATURE' : 'CREATE_NATURE', undefined, saved);
        return saved;
      }
      const saved = id
        ? await this.prisma.paidInNature.update({ where: { id }, data: common })
        : await this.prisma.paidInNature.create({ data: common });
      await this.log(actor, 'PAID_IN_NATURE', saved.id, id ? 'UPDATE_NATURE' : 'CREATE_NATURE', undefined, saved);
      return saved;
    } catch (e: any) {
      if (e?.code === 'P2002') throw new BadRequestException('A nature with that name or code already exists.');
      if (e?.code === 'P2025') throw new NotFoundException('Nature not found.');
      throw e;
    }
  }

  // -------------------------------------------------------------- Job titles
  listJobTitles(includeInactive = false) {
    return this.prisma.jobTitle.findMany({
      where: includeInactive ? {} : { active: true },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    });
  }

  async saveJobTitle(actor: any, dto: any, id?: string) {
    const code = clean(dto.code);
    const name = clean(dto.name);
    if (!id && (!code || !name)) throw new BadRequestException('Job code and name are required.');
    const data: any = {
      ...(code ? { code } : {}),
      ...(name ? { name } : {}),
      department: dto.department !== undefined ? clean(dto.department) || 'FOH' : undefined,
      tipped: dto.tipped !== undefined ? !!dto.tipped : undefined,
      defaultRate: dto.defaultRate !== undefined ? Math.max(0, Number(dto.defaultRate) || 0) : undefined,
      active: dto.active !== undefined ? !!dto.active : undefined,
      sortOrder: dto.sortOrder !== undefined ? Number(dto.sortOrder) || 0 : undefined,
    };
    try {
      const saved = id
        ? await this.prisma.jobTitle.update({ where: { id }, data })
        : await this.prisma.jobTitle.create({ data });
      await this.log(actor, 'JOB_TITLE', saved.id, id ? 'UPDATE_JOB_TITLE' : 'CREATE_JOB_TITLE', undefined, saved);
      return saved;
    } catch (e: any) {
      if (e?.code === 'P2002') throw new BadRequestException(`Job code ${code} already exists.`);
      if (e?.code === 'P2025') throw new NotFoundException('Job title not found.');
      throw e;
    }
  }

  // ------------------------------------------------------- Dashboard cards
  listDashboardCards() {
    return this.prisma.dashboardCardConfig.findMany({ orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }] });
  }

  async saveDashboardCard(actor: any, key: string, dto: any) {
    const data: any = {
      label: dto.label !== undefined ? clean(dto.label) : undefined,
      active: dto.active !== undefined ? !!dto.active : undefined,
      sortOrder: dto.sortOrder !== undefined ? Number(dto.sortOrder) || 0 : undefined,
    };
    const saved = await this.prisma.dashboardCardConfig.upsert({
      where: { key },
      update: data,
      create: { key, label: data.label ?? null, active: data.active ?? true, sortOrder: data.sortOrder ?? 0 },
    });
    await this.log(actor, 'DASHBOARD_CARD', saved.id, 'UPDATE_DASHBOARD_CARD', undefined, saved);
    return saved;
  }

  // ------------------------------------------------------------ Store hours
  async getStoreHours(user: any, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    const rows = await this.prisma.storeHours.findMany({ where: { storeId }, orderBy: { dayOfWeek: 'asc' } });
    return Array.from({ length: 7 }, (_, d) => {
      const r = rows.find((x) => x.dayOfWeek === d);
      return r || { storeId, dayOfWeek: d, opensAt: '06:00', closesAt: '22:00', open24h: false, closed: false };
    });
  }

  async setStoreHours(
    actor: any,
    storeId: string,
    days: { dayOfWeek: number; opensAt?: string; closesAt?: string; open24h?: boolean; closed?: boolean }[],
  ) {
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new NotFoundException('Store not found.');
    for (const d of days || []) {
      if (!Number.isInteger(d.dayOfWeek) || d.dayOfWeek < 0 || d.dayOfWeek > 6) {
        throw new BadRequestException('dayOfWeek must be 0 (Sunday) to 6 (Saturday).');
      }
      if (!d.open24h && !d.closed) {
        if (!TIME_RE.test(d.opensAt || '') || !TIME_RE.test(d.closesAt || '')) {
          throw new BadRequestException('Opening and closing times must be HH:MM (24-hour).');
        }
      }
    }
    const before = await this.getStoreHours(actor, storeId);
    for (const d of days) {
      const data = {
        opensAt: d.opensAt || '00:00',
        closesAt: d.closesAt || '23:59',
        open24h: !!d.open24h,
        closed: !!d.closed,
      };
      await this.prisma.storeHours.upsert({
        where: { storeId_dayOfWeek: { storeId, dayOfWeek: d.dayOfWeek } },
        update: data,
        create: { storeId, dayOfWeek: d.dayOfWeek, ...data },
      });
    }
    const after = await this.getStoreHours(actor, storeId);
    await this.log(actor, 'STORE', storeId, 'SET_STORE_HOURS', before, after);
    return after;
  }

  async updateStoreSettings(
    actor: any,
    storeId: string,
    dto: {
      name?: string;
      phone?: string;
      email?: string;
      hiringEmail?: string;
      gmName?: string;
      address?: string;
      targetLaborPct?: number;
      targetFoodPct?: number;
      status?: string;
      notes?: string;
    },
  ) {
    const before = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!before) throw new NotFoundException('Store not found.');
    if (dto.status && !['ACTIVE', 'INACTIVE', 'CLOSED'].includes(dto.status)) {
      throw new BadRequestException('Status must be ACTIVE, INACTIVE or CLOSED.');
    }
    for (const k of ['targetLaborPct', 'targetFoodPct'] as const) {
      if (dto[k] !== undefined && (isNaN(Number(dto[k])) || Number(dto[k]) < 0 || Number(dto[k]) > 100)) {
        throw new BadRequestException(`${k} must be between 0 and 100.`);
      }
    }
    const data: any = {};
    for (const k of ['name', 'phone', 'email', 'hiringEmail', 'gmName', 'address', 'status', 'notes'] as const) {
      if (dto[k] !== undefined) data[k] = k === 'name' || k === 'phone' || k === 'email' || k === 'address' ? String(dto[k]).trim() : clean(dto[k]);
    }
    if (dto.targetLaborPct !== undefined) data.targetLaborPct = Number(dto.targetLaborPct);
    if (dto.targetFoodPct !== undefined) data.targetFoodPct = Number(dto.targetFoodPct);
    const updated = await this.prisma.store.update({ where: { id: storeId }, data, include: { entity: true } });
    await this.log(actor, 'STORE', storeId, 'UPDATE_STORE_SETTINGS', before, data);
    return updated;
  }
}
