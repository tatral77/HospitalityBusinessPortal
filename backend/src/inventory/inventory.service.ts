import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApprovalDecision, ApprovalLevel, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { countsInFoodCost, invoiceSign, recapBucket } from '../invoices/recap-bucket';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  // FR-2.01: Parse pack qty from McLane UOM string (e.g. "CA-144EA" -> 144, "CA-6EA" -> 6, "CA-36PK" -> 36)
  parsePackQtyFromUom(uom: string): number {
    if (!uom) return 1;
    const match = uom.toUpperCase().match(/CA-(\d+)/) || uom.toUpperCase().match(/(\d+)/);
    if (match && Number(match[1]) > 0) {
      return Number(match[1]);
    }
    return 1;
  }

  async listItems(params?: { homeArea?: string; category?: string; vendorName?: string }) {
    return this.prisma.item.findMany({
      where: {
        ...(params?.homeArea && params.homeArea !== 'ALL' ? { homeArea: params.homeArea } : {}),
        ...(params?.category && params.category !== 'ALL' ? { category: params.category } : {}),
        ...(params?.vendorName && params.vendorName !== 'ALL'
          ? { vendorName: params.vendorName }
          : {}),
      },
      include: {
        priceHistory: {
          orderBy: { effectiveOn: 'desc' },
          take: 5,
        },
      },
      orderBy: [{ homeArea: 'asc' }, { description: 'asc' }],
    });
  }

  // FR-2.01 & FR-2.02: Import McLane Order Guide & flag new items, price changes, and dropped items
  async importOrderGuide(
    user: any,
    dto: {
      sourceGuideDate?: string;
      markMissingAsDropped?: boolean;
      rows: Array<{
        vendorItemNo: string;
        description: string;
        uom: string;
        casePrice: number;
        buildToQty?: number;
        homeArea?: string;
        category?: string;
        glCode?: string;
      }>;
    },
  ) {
    if (user.primaryRole === Role.VIEWER || user.primaryRole === Role.SHIFT_MGR) {
      throw new ForbiddenException('Not authorized to import order guides.');
    }

    const existingItems = await this.prisma.item.findMany({
      where: { vendorName: 'McLane' },
    });
    const existingMap = new Map(existingItems.map((i) => [i.vendorItemNo, i]));
    const seenNos = new Set<string>();

    let newCount = 0;
    let priceChangedCount = 0;
    let unchangedCount = 0;

    for (const row of dto.rows || []) {
      const itemNo = String(row.vendorItemNo || '').trim();
      if (!itemNo) continue;
      seenNos.add(itemNo);

      const packQty = this.parsePackQtyFromUom(row.uom);
      const casePrice = round2(Number(row.casePrice || 0));
      const existing = existingMap.get(itemNo);

      if (!existing) {
        const created = await this.prisma.item.create({
          data: {
            vendorItemNo: itemNo,
            description: row.description.trim(),
            vendorName: 'McLane',
            uom: row.uom.trim().toUpperCase(),
            packQty,
            homeArea: row.homeArea || 'Freezer',
            category: row.category || 'FOOD',
            glCode: row.glCode || '5001 Food COGS',
            buildToQty: Number(row.buildToQty ?? 4),
            casePrice,
            changeFlag: 'NEW_ITEM',
            active: true,
          },
        });
        await this.prisma.itemPrice.create({
          data: {
            itemId: created.id,
            vendorName: 'McLane',
            casePrice,
            sourceGuideDate: dto.sourceGuideDate || new Date().toISOString().slice(0, 10),
          },
        });
        newCount++;
      } else {
        const priceChanged = Math.abs(existing.casePrice - casePrice) >= 0.01;
        const flag = priceChanged ? 'PRICE_CHANGE' : 'UNCHANGED';
        await this.prisma.item.update({
          where: { id: existing.id },
          data: {
            description: row.description.trim(),
            uom: row.uom.trim().toUpperCase(),
            packQty,
            homeArea: row.homeArea || existing.homeArea,
            category: row.category || existing.category,
            glCode: row.glCode || existing.glCode,
            buildToQty: row.buildToQty !== undefined ? Number(row.buildToQty) : existing.buildToQty,
            previousCasePrice: priceChanged ? existing.casePrice : existing.previousCasePrice,
            casePrice,
            changeFlag: flag,
            active: true,
          },
        });
        if (priceChanged) {
          await this.prisma.itemPrice.create({
            data: {
              itemId: existing.id,
              vendorName: 'McLane',
              casePrice,
              sourceGuideDate: dto.sourceGuideDate || new Date().toISOString().slice(0, 10),
            },
          });
          priceChangedCount++;
        } else {
          unchangedCount++;
        }
      }
    }

    let droppedCount = 0;
    if (dto.markMissingAsDropped) {
      for (const oldItem of existingItems) {
        if (!seenNos.has(oldItem.vendorItemNo) && oldItem.active) {
          await this.prisma.item.update({
            where: { id: oldItem.id },
            data: { changeFlag: 'DROPPED', active: false },
          });
          droppedCount++;
        }
      }
    }

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'ORDER_GUIDE',
      objectId: dto.sourceGuideDate || 'LATEST',
      action: 'IMPORT_MCLANE_ORDER_GUIDE',
      newValue: { newCount, priceChangedCount, unchangedCount, droppedCount },
    });

    return {
      newCount,
      priceChangedCount,
      unchangedCount,
      droppedCount,
      items: await this.listItems(),
    };
  }

  // FR-2.04: Office users update produce prices; store users cannot
  async updateProducePrice(
    user: any,
    itemId: string,
    dto: { casePrice: number; partialUnit?: string; partialPrice?: number },
  ) {
    const officeRoles: Role[] = [Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT];
    if (!officeRoles.includes(user.primaryRole)) {
      throw new ForbiddenException(
        'Only Office users (Owner, Director of Operations, Accountant) can update produce prices; store users cannot.',
      );
    }

    const item = await this.prisma.item.findUnique({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Item not found.');

    const casePrice = round2(Number(dto.casePrice));
    const partialPrice =
      dto.partialPrice !== undefined ? round2(Number(dto.partialPrice)) : item.partialPrice;

    const updated = await this.prisma.item.update({
      where: { id: itemId },
      data: {
        previousCasePrice: item.casePrice,
        casePrice,
        partialUnit: dto.partialUnit !== undefined ? dto.partialUnit : item.partialUnit,
        partialPrice,
        changeFlag: Math.abs(item.casePrice - casePrice) >= 0.01 ? 'PRICE_CHANGE' : item.changeFlag,
      },
    });

    await this.prisma.itemPrice.create({
      data: {
        itemId: item.id,
        vendorName: item.vendorName,
        casePrice,
        partialUnit: updated.partialUnit,
        partialPrice: updated.partialPrice,
        sourceGuideDate: new Date().toISOString().slice(0, 10),
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'ITEM',
      objectId: itemId,
      action: 'UPDATE_PRODUCE_PRICE',
      oldValue: { casePrice: item.casePrice, partialPrice: item.partialPrice },
      newValue: { casePrice: updated.casePrice, partialPrice: updated.partialPrice },
    });

    return updated;
  }

  // FR-2.05, FR-2.06, FR-2.07, FR-2.08: Record McLane & Produce Invoices / Credit Memos & sync to Weekly Recap
  async listInvoices(user: any, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.prisma.vendorInvoice.findMany({
      where: { storeId },
      include: {
        week: true,
        lines: { include: { item: true } },
      },
      orderBy: { date: 'desc' },
    });
  }

  async createInvoice(
    user: any,
    dto: {
      storeId: string;
      weekId?: string;
      vendorName: string;
      invoiceNo: string;
      poNumber?: string;
      date: string;
      type: 'INVOICE' | 'CREDIT';
      reasonCode?: string;
      total: number;
      foodAmount: number;
      fileName?: string;
    },
  ) {
    this.auth.assertStoreAccess(user, dto.storeId);

    const total = round2(Number(dto.total));
    const foodAmount = round2(Number(dto.foodAmount));
    if (total <= 0) {
      throw new BadRequestException('Invoice/Credit total must be a positive amount.');
    }
    if (foodAmount > total) {
      throw new BadRequestException('Food portion cannot exceed total invoice amount.');
    }

    if (dto.type === 'CREDIT' && !dto.reasonCode?.trim()) {
      throw new BadRequestException(
        'Credit memos require a reason code (Add On, Damaged, Refusal, Route Return Shortage, Spoilage, Shortage, Mispick).',
      );
    }

    const nonFoodAmount = round2(total - foodAmount);
    const invDate = new Date(dto.date);

    // Find matching Denny's week if weekId not explicitly provided
    let weekId = dto.weekId || null;
    if (!weekId) {
      const matchingWeek = await this.prisma.dennysWeek.findFirst({
        where: {
          startsAt: { lte: new Date(dto.date + 'T23:59:59.999Z') },
          endsAt: { gte: new Date(dto.date + 'T00:00:00.000Z') },
        },
      });
      if (matchingWeek) {
        weekId = matchingWeek.id;
      }
    }

    const vendor = await this.prisma.vendor.findFirst({
      where: { name: { equals: dto.vendorName, mode: 'insensitive' } },
    });
    const termsDays = vendor?.termsDays ?? 14;

    const created = await this.prisma.vendorInvoice.create({
      data: {
        storeId: dto.storeId,
        weekId,
        vendorId: vendor?.id || null,
        status: 'POSTED',
        source: 'MANUAL',
        termsDays,
        dueDate: new Date(invDate.getTime() + termsDays * 86400000),
        postedById: user.id,
        postedAt: new Date(),
        vendorName: dto.vendorName,
        invoiceNo: dto.invoiceNo.trim(),
        poNumber: dto.poNumber?.trim() || null,
        date: invDate,
        type: dto.type,
        reasonCode: dto.reasonCode || null,
        total,
        foodAmount,
        nonFoodAmount,
        fileName: dto.fileName || null,
        syncedToRecap: !!weekId,
      },
      include: { week: true },
    });

    // FR-2.08: Invoice totals flow into the Weekly Recap (McLane Total, McLane Food, Produce) by invoice date
    if (weekId) {
      await this.syncWeekInvoicesToRecap(dto.storeId, weekId, user);
    }

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'VENDOR_INVOICE',
      objectId: created.id,
      action: `RECORD_${dto.type}`,
      newValue: created,
    });

    return created;
  }

  /**
   * Recompute the week's McLane / produce figures from its posted invoices.
   * `force` rewrites a vendor group even when no invoice is left in the week
   * (used after an invoice is removed or moved out of it).
   */
  async syncWeekInvoicesToRecap(
    storeId: string,
    weekId: string,
    user: any,
    force: { mclane?: boolean; produce?: boolean } = {},
  ) {
    const allInvoices = await this.prisma.vendorInvoice.findMany({
      where: { storeId, weekId },
      include: { vendor: { select: { type: true } } },
    });
    // Only posted (or paid) invoices count; uploads awaiting review and voided ones do not.
    // McLane invoices feed McLane Total / Food, produce vendors feed Produce, other vendors
    // stay in Accounts Payable only. Credit memos subtract from their week.
    const bucketOf = (i: (typeof allInvoices)[number]) => recapBucket(i.vendorName, i.vendor?.type);
    const invoices = allInvoices.filter((i) => i.status === 'POSTED' || i.status === 'PAID');
    const touchedByWorkflow = (i: { source: string; status: string }) =>
      i.source !== 'MANUAL' || i.status === 'VOID' || i.status === 'POSTED' || i.status === 'PAID';
    const hadMclane = !!force.mclane || allInvoices.some((i) => bucketOf(i) === 'MCLANE' && touchedByWorkflow(i));
    const hadProduce = !!force.produce || allInvoices.some((i) => bucketOf(i) === 'PRODUCE' && touchedByWorkflow(i));

    let mclaneTotal = 0;
    let mclaneFood = 0;
    let produce = 0;

    for (const inv of invoices) {
      const sign = invoiceSign(inv.type);
      const bucket = bucketOf(inv);
      if (bucket === 'MCLANE') {
        mclaneTotal = round2(mclaneTotal + sign * inv.total);
        mclaneFood = round2(mclaneFood + sign * inv.foodAmount);
      } else if (bucket === 'PRODUCE') {
        produce = round2(produce + sign * inv.foodAmount);
      }
    }

    let existingRecap = await this.prisma.weeklyRecap.findUnique({
      where: { storeId_weekId: { storeId, weekId } },
    });
    // Posting an invoice into a week that has no recap yet starts that week's recap.
    if (!existingRecap && invoices.length > 0) {
      existingRecap = await this.prisma.weeklyRecap.create({ data: { storeId, weekId, status: 'DRAFT' } });
    }

    if (existingRecap && existingRecap.status !== 'LOCKED') {
      await this.prisma.weeklyRecap.update({
        where: { id: existingRecap.id },
        data: {
          // Overwrite when invoices exist; when uploads/voids touched the vendor, write
          // the (possibly zero) total so a voided invoice no longer counts.
          ...(mclaneTotal !== 0 || hadMclane ? { mclaneTotal, mclaneFood } : {}),
          ...(produce !== 0 || hadProduce ? { produce } : {}),
        },
      });
    }
  }

  // ==========================================================================
  // MONTHLY INVENTORY COUNT & FOOD COST ENGINE (to)
  // ==========================================================================

  // FR-2.10: Calculate line cases and value
  computeCountLineValue(item: any, boxes: number, packets: number) {
    const b = Number(boxes || 0);
    const p = Number(packets || 0);

    // Produce items: cases * casePrice + partials * partialPrice 
    if (item.homeArea === 'Produce' || item.vendorName === 'Brothers Produce') {
      const caseVal = b * Number(item.casePrice || 0);
      const partialVal = p * Number(item.partialPrice || 0);
      const totalValue = round2(caseVal + partialVal);
      const packQty = Number(item.packQty || 1);
      const totalCases = round4(b + (packQty > 1 ? p / packQty : p * 0.1));
      return { totalCases, value: totalValue };
    }

    // Standard McLane items: Total Cases = boxes + packets / packQty; Total Value = Total Cases * casePrice
    const packQty = Math.max(1, Number(item.packQty || 1));
    const totalCases = round4(b + p / packQty);
    const value = round2(totalCases * Number(item.casePrice || 0));
    return { totalCases, value };
  }

  async getOrCreateMonthlyCount(user: any, storeId: string, year: number, month: number) {
    this.auth.assertStoreAccess(user, storeId);

    // Check prior month closing inventory to carry over automatically 
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const priorCount = await this.prisma.inventoryCount.findUnique({
      where: {
        storeId_year_month: { storeId, year: prevYear, month: prevMonth },
      },
      include: { lines: true },
    });

    let count = await this.prisma.inventoryCount.findUnique({
      where: {
        storeId_year_month: { storeId, year, month },
      },
      include: {
        store: { include: { entity: true } },
        lines: {
          include: { item: true },
          orderBy: [{ location: 'asc' }],
        },
      },
    });

    if (!count) {
      const openingValue = priorCount ? round2(priorCount.closingValue) : 20000.0;
      count = await this.prisma.inventoryCount.create({
        data: {
          storeId,
          year,
          month,
          openingValue,
          monthlySales: 55000.0,
          status: 'DRAFT',
        },
        include: {
          store: { include: { entity: true } },
          lines: {
            include: { item: true },
            orderBy: [{ location: 'asc' }],
          },
        },
      });
    } else if (priorCount && count.status === 'DRAFT' && count.openingValue !== round2(priorCount.closingValue)) {
      // Ensure FR-2.11 carry-over stays locked to prior month closing
      await this.prisma.inventoryCount.update({
        where: { id: count.id },
        data: { openingValue: round2(priorCount.closingValue) },
      });
    }

    return this.recalculateMonthlyCount(count.id, priorCount);
  }

  async recalculateMonthlyCount(countId: string, priorCountArg?: any) {
    const count = await this.prisma.inventoryCount.findUnique({
      where: { id: countId },
      include: {
        store: { include: { entity: true } },
        lines: {
          include: { item: true },
          orderBy: [{ location: 'asc' }],
        },
      },
    });
    if (!count) throw new NotFoundException('Inventory count not found');

    // A closed (LOCKED) month is frozen: show its stored figures, never recompute or overwrite them.
    // Recomputing would replace the closing value next month carries over as its opening value.
    if (count.status === 'LOCKED') {
      const byLocation: Record<string, number> = {};
      const bySubLocation: Record<string, number> = {};
      for (const line of count.lines) {
        byLocation[line.location] = round2((byLocation[line.location] || 0) + line.value);
        const key = line.subLocation ? `${line.location} › ${line.subLocation}` : line.location;
        bySubLocation[key] = round2((bySubLocation[key] || 0) + line.value);
      }
      return {
        ...count,
        byLocation,
        bySubLocation,
        effectiveOpening: count.openingOverride ?? count.openingValue,
        effectiveSales: count.netSalesOverride ?? count.monthlySales,
        grandTotalClosing: round2(count.closingValue + count.closingNonFoodValue),
        invoiceDerivedNetFood: null,
        invoiceDerivedNonFood: null,
        mclaneInvoices: [],
        produceInvoices: [],
        foodPaidOutsDetail: [],
        foodPaidInsDetail: [],
      };
    }

    const prevYear = count.month === 1 ? count.year - 1 : count.year;
    const prevMonth = count.month === 1 ? 12 : count.month - 1;
    const priorCount =
      priorCountArg !== undefined
        ? priorCountArg
        : await this.prisma.inventoryCount.findUnique({
            where: {
              storeId_year_month: {
                storeId: count.storeId,
                year: prevYear,
                month: prevMonth,
              },
            },
            include: { lines: true },
          });

    let closingFoodValue = 0;
    let closingNonFoodValue = 0;
    const byLocation: Record<string, number> = {
      Freezer: 0,
      Cooler: 0,
      'Dry Storage': 0,
      Kitchen: 0,
      'Server Aisle': 0,
      Produce: 0,
    };

    const priorLineMap = new Map<string, number>();
    for (const pl of priorCount?.lines || []) {
      const prevVal = priorLineMap.get(pl.itemId) || 0;
      priorLineMap.set(pl.itemId, round2(prevVal + pl.value));
    }

    const warnings: string[] = [];

    for (const line of count.lines) {
      byLocation[line.location] = round2((byLocation[line.location] || 0) + line.value);
      if (line.item.category === 'NON_FOOD') {
        closingNonFoodValue = round2(closingNonFoodValue + line.value);
      } else {
        closingFoodValue = round2(closingFoodValue + line.value);
      }

      // FR-2.13: Warn on any line value above threshold ($1,500) or > 3x last month
      const lastMonthItemVal = priorLineMap.get(line.itemId) || 0;
      if (lastMonthItemVal > 0 && line.value > lastMonthItemVal * 3) {
        warnings.push(
          `Line "${line.item.description}" in ${line.location} ($${line.value.toFixed(2)}) is more than 3× last month ($${lastMonthItemVal.toFixed(2)}) — check if packets were entered as boxes.`,
        );
      } else if (line.value > 2500) {
        warnings.push(
          `High line value warning: "${line.item.description}" in ${line.location} is $${line.value.toFixed(2)}.`,
        );
      }
    }

    // Derive this month's purchases from posted invoices + food/non-food paid outs/ins;
    // netFoodPurchasesOverride/netNonFoodPurchasesOverride (set via setOverrides, with a
    // reason) replace this derived figure when present.
    const startOfMonth = new Date(Date.UTC(count.year, count.month - 1, 1, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(count.year, count.month, 0, 23, 59, 59, 999));

    const [monthInvoices, monthFoodPaidOuts, monthFoodPaidIns] = await Promise.all([
      this.prisma.vendorInvoice.findMany({
        where: {
          storeId: count.storeId,
          date: { gte: startOfMonth, lte: endOfMonth },
          status: { in: ['POSTED', 'PAID'] },
        },
        include: { vendor: { select: { type: true } } },
      }),
      this.prisma.paidOut.findMany({
        where: {
          storeId: count.storeId,
          date: { gte: startOfMonth, lte: endOfMonth },
          nature: { affectsFoodCost: true },
          voidedAt: null,
        },
        include: { nature: true },
      }),
      this.prisma.paidIn.findMany({
        where: {
          storeId: count.storeId,
          date: { gte: startOfMonth, lte: endOfMonth },
          nature: { affectsFoodCost: true },
          voidedAt: null,
        },
        include: { nature: true },
      }),
    ]);

    let invoiceDerivedNetFood = 0;
    let invoiceDerivedNonFood = 0;
    for (const inv of monthInvoices) {
      // Service / other vendors (sanitation, repairs, telecom) are not food-cost purchases.
      if (!countsInFoodCost(inv.vendorName, inv.vendor?.type)) continue;
      if (inv.type === 'INVOICE') {
        invoiceDerivedNetFood = round2(invoiceDerivedNetFood + inv.foodAmount);
        invoiceDerivedNonFood = round2(invoiceDerivedNonFood + inv.nonFoodAmount);
      } else {
        invoiceDerivedNetFood = round2(invoiceDerivedNetFood - inv.foodAmount);
        invoiceDerivedNonFood = round2(invoiceDerivedNonFood - inv.nonFoodAmount);
      }
    }
    for (const po of monthFoodPaidOuts) {
      invoiceDerivedNetFood = round2(invoiceDerivedNetFood + po.amount);
    }
    for (const pi of monthFoodPaidIns) {
      invoiceDerivedNetFood = round2(invoiceDerivedNetFood - pi.amount);
    }

    const netFoodPurchases =
      count.netFoodPurchasesOverride !== null && count.netFoodPurchasesOverride !== undefined
        ? count.netFoodPurchasesOverride
        : invoiceDerivedNetFood;
    const netNonFoodPurchases =
      count.netNonFoodPurchasesOverride !== null && count.netNonFoodPurchasesOverride !== undefined
        ? count.netNonFoodPurchasesOverride
        : invoiceDerivedNonFood;

    // FR-2.12 & Section 13.3:
    // Cost of Food Used = Opening + Net Food Purchases - Closing
    // Monthly Food Cost % = Cost of Food Used / Monthly Sales
    // Overrides (with a recorded reason) replace the carried-over opening value and the sales figure.
    const effectiveOpening =
      count.openingOverride !== null && count.openingOverride !== undefined
        ? count.openingOverride
        : count.openingValue;
    const effectiveSales =
      count.netSalesOverride !== null && count.netSalesOverride !== undefined
        ? count.netSalesOverride
        : count.monthlySales;
    const costOfFoodUsed = round2(effectiveOpening + netFoodPurchases - closingFoodValue);
    const foodCostPct =
      effectiveSales > 0 ? round2((costOfFoodUsed / effectiveSales) * 100) : 0;
    const nonFoodPct =
      effectiveSales > 0 ? round2((netNonFoodPurchases / effectiveSales) * 100) : 0;

    // FR-2.13: Warn if food cost % moves more than 2 points from last month
    if (priorCount && priorCount.foodCostPct > 0) {
      const delta = Math.abs(foodCostPct - priorCount.foodCostPct);
      if (delta > 2.0) {
        warnings.push(
          `Food Cost % (${foodCostPct.toFixed(2)}%) moved by ${delta.toFixed(2)} points from prior month (${priorCount.foodCostPct.toFixed(2)}%) — exceeds 2.0 pt threshold.`,
        );
      }
    }

    // FR-2.13: Check Counted By on every area
    const missingCountedBy: string[] = [];
    if (!count.countedByFreezer) missingCountedBy.push('Freezer');
    if (!count.countedByCooler) missingCountedBy.push('Walk-In Cooler');
    if (!count.countedByDry) missingCountedBy.push('Dry Storage');
    if (!count.countedByProduce) missingCountedBy.push('Produce');
    if (missingCountedBy.length > 0) {
      warnings.push(
        `Counted By signature required before submit for: ${missingCountedBy.join(', ')}.`,
      );
    }

    const updated = await this.prisma.inventoryCount.update({
      where: { id: count.id },
      data: {
        closingValue: closingFoodValue,
        closingNonFoodValue,
        netFoodPurchases,
        netNonFoodPurchases,
        costOfFoodUsed,
        foodCostPct,
        nonFoodPct,
        warnings,
      },
      include: {
        store: { include: { entity: true } },
        lines: {
          include: { item: true },
          orderBy: [{ location: 'asc' }],
        },
      },
    });

    const bySubLocation: Record<string, number> = {};
    for (const line of count.lines) {
      const key = line.subLocation ? `${line.location} › ${line.subLocation}` : line.location;
      bySubLocation[key] = round2((bySubLocation[key] || 0) + line.value);
    }

    // Raw rows behind invoiceDerivedNetFood/NonFood, so the Summary screen can show
    // each McLane/Produce order, credit, and food paid out/in the way the Excel
    // workbook's Summary tab does — read-only, since this data is already captured
    // elsewhere (Payables/Weekly Recap) rather than re-typed here.
    const mclaneInvoices = monthInvoices
      .filter((inv) => countsInFoodCost(inv.vendorName, inv.vendor?.type) && recapBucket(inv.vendorName, inv.vendor?.type) === 'MCLANE')
      .map((inv) => ({
        id: inv.id,
        date: inv.date,
        invoiceNo: inv.invoiceNo,
        type: inv.type,
        total: inv.total,
        foodAmount: inv.foodAmount,
        nonFoodAmount: inv.nonFoodAmount,
      }));
    const produceInvoices = monthInvoices
      .filter((inv) => countsInFoodCost(inv.vendorName, inv.vendor?.type) && recapBucket(inv.vendorName, inv.vendor?.type) === 'PRODUCE')
      .map((inv) => ({ id: inv.id, date: inv.date, invoiceNo: inv.invoiceNo, type: inv.type, total: inv.total }));
    const foodPaidOutsDetail = monthFoodPaidOuts.map((po) => ({
      id: po.id,
      date: po.date,
      description: po.description,
      amount: po.amount,
      nature: po.nature?.name,
    }));
    const foodPaidInsDetail = monthFoodPaidIns.map((pi) => ({
      id: pi.id,
      date: pi.date,
      description: pi.description,
      amount: pi.amount,
      nature: pi.nature?.name,
    }));

    return {
      ...updated,
      byLocation,
      bySubLocation,
      effectiveOpening,
      effectiveSales,
      grandTotalClosing: round2(closingFoodValue + closingNonFoodValue),
      invoiceDerivedNetFood,
      invoiceDerivedNonFood,
      mclaneInvoices,
      produceInvoices,
      foodPaidOutsDetail,
      foodPaidInsDetail,
    };
  }

  private assertCountEditable(count: { status: string }) {
    if (count.status === 'LOCKED') {
      throw new BadRequestException(
        'This month is CLOSED. A Director, Owner or Accountant must reopen it (with a reason) before changes.',
      );
    }
  }

  private async lineValue(dto: { itemId: string; boxes: number; packets: number }) {
    const item = await this.prisma.item.findUnique({ where: { id: dto.itemId } });
    if (!item) throw new NotFoundException('Item not found.');
    const boxes = Number(dto.boxes || 0);
    const packets = Number(dto.packets || 0);
    if (boxes < 0 || packets < 0 || isNaN(boxes) || isNaN(packets)) {
      throw new BadRequestException('Count quantities cannot be negative.');
    }
    return { boxes, packets, ...this.computeCountLineValue(item, boxes, packets) };
  }

  /** Save many count lines in one request (whole storage area at once). Zero lines are removed. */
  async upsertCountLinesBatch(
    user: any,
    countId: string,
    lines: { itemId: string; location: string; subLocation?: string; boxes: number; packets: number }[],
  ) {
    const count = await this.prisma.inventoryCount.findUnique({ where: { id: countId } });
    if (!count) throw new NotFoundException('Inventory count not found.');
    this.auth.assertStoreAccess(user, count.storeId);
    this.assertCountEditable(count);
    if (!Array.isArray(lines) || lines.length === 0) throw new BadRequestException('No lines to save.');
    if (lines.length > 1000) throw new BadRequestException('Save at most 1,000 lines at a time.');

    const prepared = [];
    for (const l of lines) {
      if (!l.location) throw new BadRequestException('Every line needs a location.');
      prepared.push({ ...l, subLocation: (l.subLocation || '').trim(), ...(await this.lineValue(l)) });
    }
    await this.prisma.$transaction(
      prepared.map((l) => {
        const key = {
          countId_itemId_location_subLocation: {
            countId,
            itemId: l.itemId,
            location: l.location,
            subLocation: l.subLocation,
          },
        };
        if (l.boxes === 0 && l.packets === 0) {
          return this.prisma.inventoryCountLine.deleteMany({
            where: { countId, itemId: l.itemId, location: l.location, subLocation: l.subLocation },
          });
        }
        return this.prisma.inventoryCountLine.upsert({
          where: key,
          update: { boxes: l.boxes, packets: l.packets, totalCases: l.totalCases, value: l.value },
          create: {
            countId,
            itemId: l.itemId,
            location: l.location,
            subLocation: l.subLocation,
            boxes: l.boxes,
            packets: l.packets,
            totalCases: l.totalCases,
            value: l.value,
          },
        });
      }),
    );
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'INVENTORY_COUNT',
      objectId: countId,
      action: 'BATCH_SAVE_COUNT_LINES',
      newValue: { lines: prepared.length },
    });
    return this.recalculateMonthlyCount(countId);
  }

  /** Override the carried-over opening value, the month's net sales, and/or the
   * invoice-derived net food/non-food purchases, each with a reason. */
  async setOverrides(
    user: any,
    countId: string,
    dto: {
      openingOverride?: number | null;
      openingOverrideReason?: string;
      netSalesOverride?: number | null;
      netSalesOverrideReason?: string;
      netFoodPurchasesOverride?: number | null;
      netFoodPurchasesOverrideReason?: string;
      netNonFoodPurchasesOverride?: number | null;
      netNonFoodPurchasesOverrideReason?: string;
    },
  ) {
    const count = await this.prisma.inventoryCount.findUnique({ where: { id: countId } });
    if (!count) throw new NotFoundException('Inventory count not found.');
    this.auth.assertStoreAccess(user, count.storeId);
    this.assertCountEditable(count);
    const data: any = {};
    if (dto.openingOverride !== undefined) {
      if (dto.openingOverride === null) {
        data.openingOverride = null;
        data.openingOverrideReason = null;
      } else {
        const v = round2(Number(dto.openingOverride));
        if (isNaN(v) || v < 0) throw new BadRequestException('Opening override must be zero or more.');
        if (!dto.openingOverrideReason?.trim()) throw new BadRequestException('A reason is required for an opening override.');
        data.openingOverride = v;
        data.openingOverrideReason = dto.openingOverrideReason.trim();
      }
    }
    if (dto.netSalesOverride !== undefined) {
      if (dto.netSalesOverride === null) {
        data.netSalesOverride = null;
        data.netSalesOverrideReason = null;
      } else {
        const v = round2(Number(dto.netSalesOverride));
        if (isNaN(v) || v <= 0) throw new BadRequestException('Net sales override must be greater than zero.');
        if (!dto.netSalesOverrideReason?.trim()) throw new BadRequestException('A reason is required for a net sales override.');
        data.netSalesOverride = v;
        data.netSalesOverrideReason = dto.netSalesOverrideReason.trim();
      }
    }
    if (dto.netFoodPurchasesOverride !== undefined) {
      if (dto.netFoodPurchasesOverride === null) {
        data.netFoodPurchasesOverride = null;
        data.netFoodPurchasesOverrideReason = null;
      } else {
        const v = round2(Number(dto.netFoodPurchasesOverride));
        if (isNaN(v)) throw new BadRequestException('Net food purchases override must be a number.');
        if (!dto.netFoodPurchasesOverrideReason?.trim()) throw new BadRequestException('A reason is required for a net food purchases override.');
        data.netFoodPurchasesOverride = v;
        data.netFoodPurchasesOverrideReason = dto.netFoodPurchasesOverrideReason.trim();
      }
    }
    if (dto.netNonFoodPurchasesOverride !== undefined) {
      if (dto.netNonFoodPurchasesOverride === null) {
        data.netNonFoodPurchasesOverride = null;
        data.netNonFoodPurchasesOverrideReason = null;
      } else {
        const v = round2(Number(dto.netNonFoodPurchasesOverride));
        if (isNaN(v)) throw new BadRequestException('Net non-food purchases override must be a number.');
        if (!dto.netNonFoodPurchasesOverrideReason?.trim()) throw new BadRequestException('A reason is required for a net non-food purchases override.');
        data.netNonFoodPurchasesOverride = v;
        data.netNonFoodPurchasesOverrideReason = dto.netNonFoodPurchasesOverrideReason.trim();
      }
    }
    await this.prisma.inventoryCount.update({ where: { id: countId }, data });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'INVENTORY_COUNT',
      objectId: countId,
      action: 'SET_COUNT_OVERRIDES',
      oldValue: {
        openingOverride: count.openingOverride,
        netSalesOverride: count.netSalesOverride,
        netFoodPurchasesOverride: count.netFoodPurchasesOverride,
        netNonFoodPurchasesOverride: count.netNonFoodPurchasesOverride,
      },
      newValue: data,
    });
    return this.recalculateMonthlyCount(countId);
  }

  async closeCount(user: any, countId: string) {
    const count = await this.prisma.inventoryCount.findUnique({ where: { id: countId } });
    if (!count) throw new NotFoundException('Inventory count not found.');
    this.auth.assertStoreAccess(user, count.storeId);
    if (count.status === 'LOCKED') throw new BadRequestException('This month is already closed.');
    if (count.status !== 'SUBMITTED') {
      throw new BadRequestException('The count must be SUBMITTED (with Counted By on all areas) before it is closed.');
    }
    await this.prisma.inventoryCount.update({
      where: { id: countId },
      data: { status: 'LOCKED', closedById: user.id, closedAt: new Date() },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'INVENTORY_COUNT',
      objectId: countId,
      action: 'CLOSE_MONTHLY_COUNT',
      oldValue: { status: count.status },
      newValue: { status: 'LOCKED' },
    });
    return this.recalculateMonthlyCount(countId);
  }

  async reopenCount(user: any, countId: string, reason: string) {
    const count = await this.prisma.inventoryCount.findUnique({ where: { id: countId } });
    if (!count) throw new NotFoundException('Inventory count not found.');
    this.auth.assertStoreAccess(user, count.storeId);
    if (count.status !== 'LOCKED') throw new BadRequestException('Only a closed month can be reopened.');
    if (!reason?.trim()) throw new BadRequestException('A reason is required to reopen a closed month.');
    await this.prisma.inventoryCount.update({
      where: { id: countId },
      data: { status: 'DRAFT', reopenReason: reason.trim(), closedById: null, closedAt: null },
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'INVENTORY_COUNT',
      objectId: countId,
      action: 'REOPEN_MONTHLY_COUNT',
      oldValue: { status: count.status },
      newValue: { status: 'DRAFT', reason: reason.trim() },
    });
    return this.recalculateMonthlyCount(countId);
  }

  async upsertCountLine(
    user: any,
    countId: string,
    dto: {
      itemId: string;
      location: string;
      subLocation?: string;
      boxes: number;
      packets: number;
    },
  ) {
    const count = await this.prisma.inventoryCount.findUnique({ where: { id: countId } });
    if (!count) throw new NotFoundException('Inventory count not found.');
    this.auth.assertStoreAccess(user, count.storeId);
    this.assertCountEditable(count);

    const { boxes, packets, totalCases, value } = await this.lineValue(dto);
    const subLocation = (dto.subLocation || '').trim();

    await this.prisma.inventoryCountLine.upsert({
      where: {
        countId_itemId_location_subLocation: {
          countId,
          itemId: dto.itemId,
          location: dto.location,
          subLocation,
        },
      },
      update: {
        boxes,
        packets,
        totalCases,
        value,
      },
      create: {
        countId,
        itemId: dto.itemId,
        location: dto.location,
        subLocation,
        boxes,
        packets,
        totalCases,
        value,
      },
    });

    return this.recalculateMonthlyCount(countId);
  }

  async updateCountHeader(
    user: any,
    countId: string,
    dto: {
      openingValue?: number;
      monthlySales?: number;
      preparedBy?: string;
      countedByFreezer?: string;
      countedByCooler?: string;
      countedByDry?: string;
      countedByProduce?: string;
      status?: string;
    },
  ) {
    const count = await this.prisma.inventoryCount.findUnique({ where: { id: countId } });
    if (!count) throw new NotFoundException('Inventory count not found.');
    this.auth.assertStoreAccess(user, count.storeId);
    this.assertCountEditable(count);
    if (dto.status === 'LOCKED') {
      throw new BadRequestException('Use "Close month" to lock a count.');
    }

    // FR-2.13: Validate Counted By on all 4 areas before submitting
    if (dto.status === 'SUBMITTED') {
      const f = dto.countedByFreezer ?? count.countedByFreezer;
      const c = dto.countedByCooler ?? count.countedByCooler;
      const d = dto.countedByDry ?? count.countedByDry;
      const p = dto.countedByProduce ?? count.countedByProduce;
      if (!f || !c || !d || !p) {
        throw new BadRequestException(
          'Cannot submit monthly inventory until "Counted By" is entered on all 4 storage areas (Freezer, Cooler, Dry Storage, Produce).',
        );
      }
    }

    await this.prisma.inventoryCount.update({
      where: { id: countId },
      data: {
        openingValue:
          dto.openingValue !== undefined ? round2(Number(dto.openingValue)) : count.openingValue,
        monthlySales:
          dto.monthlySales !== undefined ? round2(Number(dto.monthlySales)) : count.monthlySales,
        preparedBy: dto.preparedBy !== undefined ? dto.preparedBy : count.preparedBy,
        countedByFreezer:
          dto.countedByFreezer !== undefined ? dto.countedByFreezer : count.countedByFreezer,
        countedByCooler:
          dto.countedByCooler !== undefined ? dto.countedByCooler : count.countedByCooler,
        countedByDry: dto.countedByDry !== undefined ? dto.countedByDry : count.countedByDry,
        countedByProduce:
          dto.countedByProduce !== undefined ? dto.countedByProduce : count.countedByProduce,
        status: dto.status || count.status,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'INVENTORY_COUNT',
      objectId: countId,
      action: dto.status === 'SUBMITTED' ? 'SUBMIT_MONTHLY_COUNT' : 'UPDATE_MONTHLY_COUNT',
      newValue: dto,
    });

    return this.recalculateMonthlyCount(countId);
  }

  // FR-2.16: Suggested order per item = build-to level - on hand, adjusted by 4-week average usage
  async getSuggestedOrderGuide(user: any, storeId: string, year: number, month: number) {
    this.auth.assertStoreAccess(user, storeId);
    const items = await this.prisma.item.findMany({
      where: { active: true },
      orderBy: [{ homeArea: 'asc' }, { description: 'asc' }],
    });

    const count = await this.prisma.inventoryCount.findUnique({
      where: { storeId_year_month: { storeId, year, month } },
      include: { lines: true },
    });

    const onHandByItem = new Map<string, number>();
    for (const line of count?.lines || []) {
      const prev = onHandByItem.get(line.itemId) || 0;
      onHandByItem.set(line.itemId, round4(prev + line.totalCases));
    }

    return items.map((item) => {
      const onHandCases = onHandByItem.get(item.id) || 0;
      const rawNeed = item.buildToQty - onHandCases;
      const usageAdjusted = Math.max(0, round2(rawNeed + item.avgWeeklyUsage * 0.15));
      const suggestedOrderCases = Math.max(0, Math.ceil(usageAdjusted));
      return {
        item,
        buildToQty: item.buildToQty,
        avgWeeklyUsage: item.avgWeeklyUsage,
        onHandCases,
        suggestedOrderCases,
        confirmedOrderCases: suggestedOrderCases,
        estimatedExtendedCost: round2(suggestedOrderCases * item.casePrice),
      };
    });
  }

  // FR-2.18: Waste and Spoilage Log (used for insurance claims)
  async listWasteLogs(user: any, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.prisma.wasteLog.findMany({
      where: { storeId },
      include: { item: true, store: true },
      orderBy: { date: 'desc' },
    });
  }

  async createWasteLog(
    user: any,
    dto: {
      storeId: string;
      itemId: string;
      date: string;
      qtyCases: number;
      reason: string;
      photoFileName?: string;
      notes?: string;
    },
  ) {
    this.auth.assertStoreAccess(user, dto.storeId);
    const item = await this.prisma.item.findUnique({ where: { id: dto.itemId } });
    if (!item) throw new NotFoundException('Item not found.');

    const qtyCases = round4(Number(dto.qtyCases));
    const estimatedValue = round2(qtyCases * item.casePrice);

    const created = await this.prisma.wasteLog.create({
      data: {
        storeId: dto.storeId,
        itemId: dto.itemId,
        date: new Date(dto.date),
        qtyCases,
        estimatedValue,
        reason: dto.reason,
        photoFileName: dto.photoFileName || null,
        notes: dto.notes || null,
        createdById: user.id,
      },
      include: { item: true },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'WASTE_LOG',
      objectId: created.id,
      action: 'CREATE_WASTE_LOG',
      newValue: created,
    });

    return created;
  }

  // FR-2.17: Transfers between stores recorded as paid in / paid out on both sides
  async listTransfers(user: any, storeId: string) {
    this.auth.assertStoreAccess(user, storeId);
    return this.prisma.storeTransfer.findMany({
      where: {
        OR: [{ fromStoreId: storeId }, { toStoreId: storeId }],
      },
      include: {
        fromStore: true,
        toStore: true,
        item: true,
      },
      orderBy: { date: 'desc' },
    });
  }

  async createStoreTransfer(
    user: any,
    dto: {
      fromStoreId: string;
      toStoreId: string;
      weekId: string;
      itemId: string;
      date: string;
      qtyCases: number;
      notes?: string;
    },
  ) {
    if (dto.fromStoreId === dto.toStoreId) {
      throw new BadRequestException('Cannot transfer product to the same store.');
    }
    this.auth.assertStoreAccess(user, dto.fromStoreId);

    const item = await this.prisma.item.findUnique({ where: { id: dto.itemId } });
    if (!item) throw new NotFoundException('Item not found.');

    const qtyCases = round4(Number(dto.qtyCases));
    const value = round2(qtyCases * item.casePrice);

    const transfer = await this.prisma.storeTransfer.create({
      data: {
        fromStoreId: dto.fromStoreId,
        toStoreId: dto.toStoreId,
        weekId: dto.weekId,
        itemId: dto.itemId,
        date: new Date(dto.date),
        qtyCases,
        value,
        notes: dto.notes || null,
        createdById: user.id,
      },
      include: { fromStore: true, toStore: true, item: true },
    });

    // FR-2.17: Record Paid In (credit to sender's food cost) on sending store and Paid Out on receiving store
    const [foodPoNature, mclanePiNature] = await Promise.all([
      this.prisma.paidOutNature.findFirst({ where: { code: 'FOOD_PAID_OUT' } }),
      this.prisma.paidInNature.findFirst({ where: { code: 'MCLANE_PAID_IN' } }),
    ]);

    const [fromRecap, toRecap] = await Promise.all([
      this.prisma.weeklyRecap.upsert({
        where: { storeId_weekId: { storeId: dto.fromStoreId, weekId: dto.weekId } },
        update: {},
        create: { storeId: dto.fromStoreId, weekId: dto.weekId },
      }),
      this.prisma.weeklyRecap.upsert({
        where: { storeId_weekId: { storeId: dto.toStoreId, weekId: dto.weekId } },
        update: {},
        create: { storeId: dto.toStoreId, weekId: dto.weekId },
      }),
    ]);

    if (mclanePiNature) {
      await this.prisma.paidIn.create({
        data: {
          storeId: dto.fromStoreId,
          weekId: dto.weekId,
          recapId: fromRecap.id,
          date: new Date(dto.date),
          amount: value,
          natureId: mclanePiNature.id,
          description: `Inter-store transfer OUT (${qtyCases} cs ${item.description}) to #${transfer.toStore.storeNo}`,
          createdById: user.id,
        },
      });
    }

    if (foodPoNature) {
      await this.prisma.paidOut.create({
        data: {
          storeId: dto.toStoreId,
          weekId: dto.weekId,
          recapId: toRecap.id,
          date: new Date(dto.date),
          amount: value,
          natureId: foodPoNature.id,
          description: `Inter-store transfer IN (${qtyCases} cs ${item.description}) from #${transfer.fromStore.storeNo}`,
          entryType: 'TRANSFER',
          approvalRequiredLevel: ApprovalLevel.GM,
          approvalStatus: ApprovalDecision.APPROVED,
          approvedById: user.id,
          approvedAt: new Date(),
          createdById: user.id,
        },
      });
    }

    return transfer;
  }
}

