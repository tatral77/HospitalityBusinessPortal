import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { RecapService } from '../recap/recap.service';
import { InvoicesService } from '../invoices/invoices.service';
import { ReportResult } from './export.util';

export const REPORT_CATALOG = [
  { key: 'weekly-recap', title: 'Weekly Recap — All Stores', params: ['weekId'] },
  { key: 'annual-summary', title: '52-Week Summary', params: ['storeId', 'year'] },
  { key: 'paid-outs', title: 'Paid-Out Register', params: ['from', 'to', 'storeId'] },
  { key: 'food-cost', title: 'Monthly Food Cost', params: ['year', 'month'] },
  { key: 'ap-aging', title: 'Accounts Payable Aging', params: ['storeId', 'asOf'] },
  { key: 'scheduled-labor', title: 'Scheduled Labor vs Sales', params: ['weekId'] },
  { key: 'budget-vs-actual', title: 'Labor & Food Budget vs Actual', params: ['fromWeekId', 'toWeekId', 'storeId'] },
  { key: 'forecast-vs-actual', title: 'Sales Forecast vs Actual', params: ['fromWeekId', 'toWeekId', 'storeId'] },
  { key: 'item-purchases', title: 'Item Purchases (Qty & Price)', params: ['from', 'to', 'storeId', 'groupBy', 'category'] },
];

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function storeLabel(s: { storeNo: string; city: string; state?: string }) {
  return `#${s.storeNo} ${s.city}${s.state ? ', ' + s.state : ''}`;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly recap: RecapService,
    private readonly invoices: InvoicesService,
  ) {}

  catalog() {
    return REPORT_CATALOG;
  }

  private async visibleStores(user: any, storeId?: string) {
    const visible = this.auth.getVisibleStoreIds(user);
    if (storeId && storeId !== 'ALL') {
      this.auth.assertStoreAccess(user, storeId);
      return this.prisma.store.findMany({ where: { id: storeId } });
    }
    return this.prisma.store.findMany({
      where: visible === 'ALL' ? {} : { id: { in: visible } },
      orderBy: { storeNo: 'asc' },
    });
  }

  async run(user: any, key: string, q: Record<string, string>): Promise<ReportResult> {
    switch (key) {
      case 'weekly-recap':
        return this.weeklyRecap(user, q.weekId);
      case 'annual-summary':
        return this.annualSummary(user, q.storeId, Number(q.year) || new Date().getFullYear());
      case 'paid-outs':
        return this.paidOuts(user, q);
      case 'food-cost':
        return this.foodCost(user, Number(q.year) || new Date().getFullYear(), Number(q.month) || new Date().getMonth() + 1);
      case 'ap-aging':
        return this.apAging(user, q);
      case 'scheduled-labor':
        return this.scheduledLabor(user, q.weekId);
      case 'item-purchases':
        return this.itemPurchases(user, q);
      case 'budget-vs-actual':
        return this.budgetVsActual(user, q);
      case 'forecast-vs-actual':
        return this.forecastVsActual(user, q);
      default:
        throw new NotFoundException(`Unknown report "${key}".`);
    }
  }

  private async weeklyRecap(user: any, weekId: string): Promise<ReportResult> {
    if (!weekId) throw new BadRequestException('Choose a week.');
    const week = await this.prisma.dennysWeek.findUnique({ where: { id: weekId } });
    if (!week) throw new NotFoundException('Week not found.');
    const stores = await this.visibleStores(user);
    const recaps = await this.prisma.weeklyRecap.findMany({
      where: { weekId, storeId: { in: stores.map((s) => s.id) } },
      include: { paidOuts: { include: { nature: true } }, paidIns: { include: { nature: true } }, cashDeposits: true },
    });
    const byStore = new Map(recaps.map((r) => [r.storeId, this.recap.computeRecapMetrics(r)]));
    const rows = stores.map((s) => {
      const r: any = byStore.get(s.id);
      const c = r?.computed || {};
      return {
        store: storeLabel(s),
        status: r?.status || 'NOT STARTED',
        netSale: c.netSale || 0,
        totalLabor: c.totalLabor || 0,
        laborPct: c.laborPct || 0,
        targetLaborPct: s.targetLaborPct,
        totalFoodCost: c.totalFoodCost || 0,
        foodPct: c.foodPct || 0,
        targetFoodPct: s.targetFoodPct,
        totalPaidOuts: c.totalPaidOuts || 0,
        totalPaidIns: c.totalPaidIns || 0,
        overShort: c.totalOverShort || 0,
        operatingCostPct: c.operatingCostPct || 0,
      };
    });
    const sum = (k: string) => round2(rows.reduce((a, r: any) => a + (r[k] || 0), 0));
    const netSale = sum('netSale');
    const totals = {
      netSale,
      totalLabor: sum('totalLabor'),
      laborPct: netSale ? round2((sum('totalLabor') / netSale) * 100) : 0,
      totalFoodCost: sum('totalFoodCost'),
      foodPct: netSale ? round2((sum('totalFoodCost') / netSale) * 100) : 0,
      totalPaidOuts: sum('totalPaidOuts'),
      totalPaidIns: sum('totalPaidIns'),
      overShort: sum('overShort'),
    };
    return {
      key: 'weekly-recap',
      title: 'Weekly Recap — All Stores',
      subtitle: week.label,
      columns: [
        { key: 'store', label: 'Store' },
        { key: 'status', label: 'Status' },
        { key: 'netSale', label: 'Net Sale', type: 'money' },
        { key: 'totalLabor', label: 'Total Labor', type: 'money' },
        { key: 'laborPct', label: 'Labor %', type: 'pct' },
        { key: 'targetLaborPct', label: 'Target Labor %', type: 'pct' },
        { key: 'totalFoodCost', label: 'Food Cost', type: 'money' },
        { key: 'foodPct', label: 'Food %', type: 'pct' },
        { key: 'targetFoodPct', label: 'Target Food %', type: 'pct' },
        { key: 'totalPaidOuts', label: 'Paid Outs', type: 'money' },
        { key: 'totalPaidIns', label: 'Paid Ins', type: 'money' },
        { key: 'overShort', label: 'Cash Over/(Short)', type: 'money' },
        { key: 'operatingCostPct', label: 'Op Cost %', type: 'pct' },
      ],
      rows,
      totals,
    };
  }

  private async annualSummary(user: any, storeId: string, year: number): Promise<ReportResult> {
    if (!storeId || storeId === 'ALL') throw new BadRequestException('Choose a store.');
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new NotFoundException('Store not found.');
    const weeks = await this.recap.getStoreYearlySummary(user, storeId, year);
    const rows = weeks.map((w: any) => ({
      week: w.week.label,
      status: w.status,
      netSale: w.computed.netSale,
      totalLabor: w.computed.totalLabor,
      laborPct: w.computed.laborPct,
      totalFoodCost: w.computed.totalFoodCost,
      foodPct: w.computed.foodPct,
      totalPaidOuts: w.computed.totalPaidOuts,
      overShort: w.computed.totalOverShort,
    }));
    const sum = (k: string) => round2(rows.reduce((a, r: any) => a + (r[k] || 0), 0));
    const netSale = sum('netSale');
    return {
      key: 'annual-summary',
      title: `52-Week Summary — ${storeLabel(store)}`,
      subtitle: String(year),
      columns: [
        { key: 'week', label: 'Week' },
        { key: 'status', label: 'Status' },
        { key: 'netSale', label: 'Net Sale', type: 'money' },
        { key: 'totalLabor', label: 'Total Labor', type: 'money' },
        { key: 'laborPct', label: 'Labor %', type: 'pct' },
        { key: 'totalFoodCost', label: 'Food Cost', type: 'money' },
        { key: 'foodPct', label: 'Food %', type: 'pct' },
        { key: 'totalPaidOuts', label: 'Paid Outs', type: 'money' },
        { key: 'overShort', label: 'Cash Over/(Short)', type: 'money' },
      ],
      rows,
      totals: {
        netSale,
        totalLabor: sum('totalLabor'),
        laborPct: netSale ? round2((sum('totalLabor') / netSale) * 100) : 0,
        totalFoodCost: sum('totalFoodCost'),
        foodPct: netSale ? round2((sum('totalFoodCost') / netSale) * 100) : 0,
        totalPaidOuts: sum('totalPaidOuts'),
        overShort: sum('overShort'),
      },
    };
  }

  private async paidOuts(user: any, q: Record<string, string>): Promise<ReportResult> {
    const stores = await this.visibleStores(user, q.storeId);
    const now = new Date();
    const from = q.from || new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const to = q.to || now.toISOString().slice(0, 10);
    if (from > to) throw new BadRequestException('"From" must be on or before "To".');
    const rows = await this.prisma.paidOut.findMany({
      where: {
        storeId: { in: stores.map((s) => s.id) },
        date: { gte: new Date(from + 'T00:00:00.000Z'), lte: new Date(to + 'T23:59:59.999Z') },
      },
      include: {
        store: true,
        nature: true,
        createdBy: { select: { name: true } },
        approvedBy: { select: { name: true } },
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
    const mapped = rows.map((p) => ({
      date: p.date,
      store: storeLabel(p.store),
      nature: p.nature.name,
      description: p.description,
      employee: p.employeeName || '',
      amount: p.amount,
      status: p.voidedAt ? 'VOID' : p.approvalStatus,
      level: p.approvalRequiredLevel,
      enteredBy: p.createdBy?.name || '',
      approvedBy: p.approvedBy?.name || '',
      receipt: p.receiptFileName ? 'Yes' : 'No',
    }));
    const counted = rows.filter((p) => !p.voidedAt && p.approvalStatus !== 'REJECTED');
    return {
      key: 'paid-outs',
      title: 'Paid-Out Register',
      subtitle: `${from} to ${to} · ${stores.length === 1 ? storeLabel(stores[0]) : 'All visible stores'}`,
      columns: [
        { key: 'date', label: 'Date', type: 'date' },
        { key: 'store', label: 'Store' },
        { key: 'nature', label: 'Nature' },
        { key: 'description', label: 'Description' },
        { key: 'employee', label: 'Employee' },
        { key: 'amount', label: 'Amount', type: 'money' },
        { key: 'status', label: 'Status' },
        { key: 'level', label: 'Approval Level' },
        { key: 'enteredBy', label: 'Entered By' },
        { key: 'approvedBy', label: 'Approved By' },
        { key: 'receipt', label: 'Receipt' },
      ],
      rows: mapped,
      totals: { amount: round2(counted.reduce((a, p) => a + p.amount, 0)) },
    };
  }

  private async foodCost(user: any, year: number, month: number): Promise<ReportResult> {
    if (month < 1 || month > 12) throw new BadRequestException('Month must be 1–12.');
    const stores = await this.visibleStores(user);
    const counts = await this.prisma.inventoryCount.findMany({
      where: { year, month, storeId: { in: stores.map((s) => s.id) } },
    });
    const byStore = new Map(counts.map((c) => [c.storeId, c]));
    const rows = stores.map((s) => {
      const c = byStore.get(s.id);
      const opening = c ? (c.openingOverride ?? c.openingValue) : 0;
      const sales = c ? (c.netSalesOverride ?? c.monthlySales) : 0;
      return {
        store: storeLabel(s),
        status: c ? (c.status === 'LOCKED' ? 'CLOSED' : c.status) : 'NOT STARTED',
        opening,
        purchases: c?.netFoodPurchases || 0,
        closing: c?.closingValue || 0,
        costOfFoodUsed: c?.costOfFoodUsed || 0,
        sales,
        foodCostPct: c?.foodCostPct || 0,
        targetFoodPct: s.targetFoodPct,
        variance: c ? round2((c.foodCostPct || 0) - s.targetFoodPct) : 0,
        overrides: c ? [c.openingOverride !== null ? 'Opening' : '', c.netSalesOverride !== null ? 'Sales' : ''].filter(Boolean).join(', ') : '',
      };
    });
    const sum = (k: string) => round2(rows.reduce((a, r: any) => a + (r[k] || 0), 0));
    const sales = sum('sales');
    return {
      key: 'food-cost',
      title: 'Monthly Food Cost',
      subtitle: `${year}-${String(month).padStart(2, '0')}`,
      columns: [
        { key: 'store', label: 'Store' },
        { key: 'status', label: 'Status' },
        { key: 'opening', label: 'Opening Inventory', type: 'money' },
        { key: 'purchases', label: 'Net Food Purchases', type: 'money' },
        { key: 'closing', label: 'Closing Inventory', type: 'money' },
        { key: 'costOfFoodUsed', label: 'Cost of Food Used', type: 'money' },
        { key: 'sales', label: 'Net Sales', type: 'money' },
        { key: 'foodCostPct', label: 'Food Cost %', type: 'pct' },
        { key: 'targetFoodPct', label: 'Target %', type: 'pct' },
        { key: 'variance', label: 'Variance (pts)', type: 'number' },
        { key: 'overrides', label: 'Overrides' },
      ],
      rows,
      totals: {
        opening: sum('opening'),
        purchases: sum('purchases'),
        closing: sum('closing'),
        costOfFoodUsed: sum('costOfFoodUsed'),
        sales,
        foodCostPct: sales ? round2((sum('costOfFoodUsed') / sales) * 100) : 0,
      },
    };
  }

  private async apAging(user: any, q: Record<string, string>): Promise<ReportResult> {
    const aging = await this.invoices.apAging(user, { storeId: q.storeId, asOf: q.asOf });
    return {
      key: 'ap-aging',
      title: 'Accounts Payable Aging',
      subtitle: `As of ${aging.asOf}`,
      columns: [
        { key: 'vendorName', label: 'Vendor' },
        { key: 'invoiceCount', label: 'Open Invoices', type: 'number' },
        { key: 'current', label: 'Current', type: 'money' },
        { key: 'd1_30', label: '1–30 Days', type: 'money' },
        { key: 'd31_60', label: '31–60 Days', type: 'money' },
        { key: 'd61_90', label: '61–90 Days', type: 'money' },
        { key: 'd90_plus', label: '90+ Days', type: 'money' },
        { key: 'total', label: 'Total Due', type: 'money' },
      ],
      rows: aging.vendors,
      totals: { ...aging.totals, invoiceCount: aging.invoices.length },
    };
  }

  private async scheduledLabor(user: any, weekId: string): Promise<ReportResult> {
    if (!weekId) throw new BadRequestException('Choose a week.');
    const week = await this.prisma.dennysWeek.findUnique({ where: { id: weekId } });
    if (!week) throw new NotFoundException('Week not found.');
    const stores = await this.visibleStores(user);
    const ids = stores.map((s) => s.id);
    const [shifts, recaps, sched] = await Promise.all([
      this.prisma.scheduleShift.groupBy({
        by: ['storeId'],
        where: { weekId, storeId: { in: ids } },
        _sum: { scheduledHours: true, laborCost: true },
        _count: { _all: true },
      }),
      this.prisma.weeklyRecap.findMany({ where: { weekId, storeId: { in: ids } } }),
      this.prisma.scheduleWeek.findMany({ where: { weekId, storeId: { in: ids } } }),
    ]);
    const rows = stores.map((s) => {
      const g = shifts.find((x) => x.storeId === s.id);
      const r = recaps.find((x) => x.storeId === s.id);
      const sw = sched.find((x) => x.storeId === s.id);
      const cost = round2(g?._sum.laborCost || 0);
      const sales = r?.netSale || 0;
      return {
        store: storeLabel(s),
        schedule: sw?.status || (g ? 'DRAFT' : 'NONE'),
        shifts: g?._count._all || 0,
        hours: round2(g?._sum.scheduledHours || 0),
        scheduledCost: cost,
        netSale: sales,
        scheduledLaborPct: sales ? round2((cost / sales) * 100) : 0,
        actualLabor: r?.laborSystem || 0,
        targetLaborPct: s.targetLaborPct,
      };
    });
    const sum = (k: string) => round2(rows.reduce((a, r: any) => a + (r[k] || 0), 0));
    return {
      key: 'scheduled-labor',
      title: 'Scheduled Labor vs Sales',
      subtitle: week.label,
      columns: [
        { key: 'store', label: 'Store' },
        { key: 'schedule', label: 'Schedule' },
        { key: 'shifts', label: 'Shifts', type: 'number' },
        { key: 'hours', label: 'Hours', type: 'number' },
        { key: 'scheduledCost', label: 'Scheduled Labor $', type: 'money' },
        { key: 'netSale', label: 'Net Sale', type: 'money' },
        { key: 'scheduledLaborPct', label: 'Scheduled Labor %', type: 'pct' },
        { key: 'actualLabor', label: 'Actual System Labor', type: 'money' },
        { key: 'targetLaborPct', label: 'Target %', type: 'pct' },
      ],
      rows,
      totals: {
        shifts: sum('shifts'),
        hours: sum('hours'),
        scheduledCost: sum('scheduledCost'),
        netSale: sum('netSale'),
        actualLabor: sum('actualLabor'),
      },
    };
  }

  /**
   * Quantities and spend per item from posted / paid vendor invoices, by week,
   * month or year. Credit memo lines reduce the totals. Periods use the
   * delivery date when the invoice has one.
   */
  private async itemPurchases(user: any, q: Record<string, string>): Promise<ReportResult> {
    const stores = await this.visibleStores(user, q.storeId);
    const now = new Date();
    const from = q.from || new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
    const to = q.to || now.toISOString().slice(0, 10);
    if (from > to) throw new BadRequestException('"From" must be on or before "To".');
    const groupBy = ['week', 'month', 'year'].includes(q.groupBy) ? q.groupBy : 'none';
    const category = ['FOOD', 'NON_FOOD', 'MISC'].includes(q.category) ? q.category : null;

    const lines = await this.prisma.vendorInvoiceLine.findMany({
      where: {
        ...(category ? { category } : {}),
        invoice: {
          storeId: { in: stores.map((s) => s.id) },
          status: { in: ['POSTED', 'PAID'] },
          OR: [
            { deliveryDate: { gte: new Date(from + 'T00:00:00.000Z'), lte: new Date(to + 'T23:59:59.999Z') } },
            { deliveryDate: null, date: { gte: new Date(from + 'T00:00:00.000Z'), lte: new Date(to + 'T23:59:59.999Z') } },
          ],
        },
      },
      include: {
        item: { select: { category: true, uom: true, description: true } },
        invoice: { select: { id: true, type: true, vendorName: true, date: true, deliveryDate: true, week: { select: { label: true, year: true, weekNo: true } } } },
      },
    });

    type Agg = {
      period: string;
      sortKey: string;
      itemNo: string;
      description: string;
      vendor: string;
      category: string;
      uom: string;
      qty: number;
      amount: number;
      minPrice: number | null;
      maxPrice: number | null;
      lastPrice: number | null;
      lastDate: number;
      invoices: Set<string>;
    };
    const map = new Map<string, Agg>();
    for (const l of lines) {
      const inv = l.invoice;
      const when = inv.deliveryDate || inv.date;
      const iso = when.toISOString();
      const period =
        groupBy === 'week'
          ? inv.week?.label || 'Not in a week'
          : groupBy === 'month'
            ? iso.slice(0, 7)
            : groupBy === 'year'
              ? iso.slice(0, 4)
              : '';
      const sortKey =
        groupBy === 'week' ? (inv.week ? `${inv.week.year}-${String(inv.week.weekNo).padStart(2, '0')}` : '9999') : period;
      // Credit memo lines reduce purchases. McLane prints them negative already; others are made negative here.
      const credit = inv.type === 'CREDIT';
      const qty = credit && l.qtyShipped > 0 ? -l.qtyShipped : l.qtyShipped;
      const amount = credit && l.extended > 0 ? -l.extended : l.extended;
      const itemNo = l.vendorItemNo || '';
      const desc = l.description || l.item?.description || '';
      const key = `${period}|${inv.vendorName.toLowerCase()}|${itemNo || desc.toLowerCase()}`;
      const a =
        map.get(key) ||
        ({
          period,
          sortKey,
          itemNo,
          description: desc,
          vendor: inv.vendorName,
          category: l.category || l.item?.category || '',
          uom: l.unitOfMeasure || l.item?.uom || '',
          qty: 0,
          amount: 0,
          minPrice: null,
          maxPrice: null,
          lastPrice: null,
          lastDate: 0,
          invoices: new Set<string>(),
        } as Agg);
      a.qty = round2(a.qty + qty);
      a.amount = round2(a.amount + amount);
      a.invoices.add(inv.id);
      if (!credit && l.unitPrice > 0) {
        a.minPrice = a.minPrice === null ? l.unitPrice : Math.min(a.minPrice, l.unitPrice);
        a.maxPrice = a.maxPrice === null ? l.unitPrice : Math.max(a.maxPrice, l.unitPrice);
        if (when.getTime() >= a.lastDate) {
          a.lastDate = when.getTime();
          a.lastPrice = l.unitPrice;
        }
      }
      map.set(key, a);
    }

    const rows = Array.from(map.values())
      .sort((x, y) => x.sortKey.localeCompare(y.sortKey) || y.amount - x.amount)
      .map((a) => ({
        period: a.period,
        itemNo: a.itemNo,
        description: a.description,
        vendor: a.vendor,
        category: a.category === 'NON_FOOD' ? 'Non-food' : a.category === 'FOOD' ? 'Food' : a.category === 'MISC' ? 'Misc' : '',
        uom: a.uom,
        qty: a.qty,
        amount: a.amount,
        avgPrice: a.qty ? round2(a.amount / a.qty) : null,
        minPrice: a.minPrice,
        maxPrice: a.maxPrice,
        lastPrice: a.lastPrice,
        invoices: a.invoices.size,
      }));
    const columns = [
      ...(groupBy !== 'none' ? [{ key: 'period', label: groupBy === 'week' ? 'Week' : groupBy === 'month' ? 'Month' : 'Year' }] : []),
      { key: 'itemNo', label: 'Item #' },
      { key: 'description', label: 'Description' },
      { key: 'vendor', label: 'Vendor' },
      { key: 'category', label: 'Category' },
      { key: 'uom', label: 'UOM' },
      { key: 'qty', label: 'Qty', type: 'number' as const },
      { key: 'amount', label: 'Spend', type: 'money' as const },
      { key: 'avgPrice', label: 'Avg Price', type: 'money' as const },
      { key: 'minPrice', label: 'Low Price', type: 'money' as const },
      { key: 'maxPrice', label: 'High Price', type: 'money' as const },
      { key: 'lastPrice', label: 'Last Price', type: 'money' as const },
      { key: 'invoices', label: 'Invoices', type: 'number' as const },
    ];
    const sum = (k: 'qty' | 'amount') => round2(rows.reduce((t, r) => t + (r[k] || 0), 0));
    return {
      key: 'item-purchases',
      title: 'Item Purchases (Qty & Price)',
      subtitle: `${from} to ${to}${category ? ' · ' + category.replace('_', '-').toLowerCase() : ''} · ${stores.length === 1 ? storeLabel(stores[0]) : 'All visible stores'} · posted and paid invoices`,
      columns,
      rows,
      totals: { qty: sum('qty'), amount: sum('amount') },
    };
  }

  /** Denny's weeks from q.fromWeekId to q.toWeekId, in either order. */
  private async weekRange(q: Record<string, string>) {
    if (!q.fromWeekId) throw new BadRequestException('Choose a week range.');
    const [a, b] = await Promise.all([
      this.prisma.dennysWeek.findUnique({ where: { id: q.fromWeekId } }),
      this.prisma.dennysWeek.findUnique({ where: { id: q.toWeekId || q.fromWeekId } }),
    ]);
    if (!a || !b) throw new NotFoundException('Week not found.');
    const [from, to] = a.startsAt <= b.startsAt ? [a, b] : [b, a];
    const weeks = await this.prisma.dennysWeek.findMany({
      where: { startsAt: { gte: from.startsAt, lte: to.startsAt } },
      orderBy: { startsAt: 'asc' },
    });
    return { from, to, weeks };
  }

  /** Projected sales and labor / food budgets against scheduled and actual results, per store and week. */
  private async budgetVsActual(user: any, q: Record<string, string>): Promise<ReportResult> {
    const { from, to, weeks } = await this.weekRange(q);
    const stores = await this.visibleStores(user, q.storeId);
    const storeIds = stores.map((s) => s.id);
    const weekIds = weeks.map((w) => w.id);
    const [budgets, recaps, shifts] = await Promise.all([
      this.prisma.weeklyBudget.findMany({ where: { storeId: { in: storeIds }, weekId: { in: weekIds } } }),
      this.prisma.weeklyRecap.findMany({
        where: { storeId: { in: storeIds }, weekId: { in: weekIds } },
        include: { paidOuts: { include: { nature: true } }, paidIns: { include: { nature: true } }, cashDeposits: true },
      }),
      this.prisma.scheduleShift.groupBy({
        by: ['storeId', 'weekId'],
        where: { storeId: { in: storeIds }, weekId: { in: weekIds } },
        _sum: { laborCost: true },
      }),
    ]);
    const rows = [];
    for (const w of weeks) {
      for (const st of stores) {
        const bud = budgets.find((x) => x.storeId === st.id && x.weekId === w.id);
        const rec = recaps.find((x) => x.storeId === st.id && x.weekId === w.id);
        const c: any = rec ? this.recap.computeRecapMetrics(rec).computed : null;
        const scheduled = round2(shifts.find((x) => x.storeId === st.id && x.weekId === w.id)?._sum.laborCost || 0);
        if (!bud && !c?.netSale && !scheduled) continue;
        rows.push({
          week: w.label.slice(0, 3),
          store: storeLabel(st),
          projectedSales: bud?.projectedSales ?? null,
          actualSales: c?.netSale ?? null,
          salesVariance: bud && c?.netSale ? round2(c.netSale - bud.projectedSales) : null,
          laborBudget: bud?.laborBudget ?? null,
          scheduledLabor: scheduled,
          actualLabor: c?.totalLabor ?? null,
          laborVariance: bud && c?.totalLabor ? round2(c.totalLabor - bud.laborBudget) : null,
          laborPctBudget: bud?.laborPct ?? null,
          laborPctActual: c?.netSale ? c.laborPct : null,
          foodBudget: bud?.foodBudget ?? null,
          actualFood: c?.totalFoodCost ?? null,
          foodVariance: bud && c?.totalFoodCost ? round2(c.totalFoodCost - bud.foodBudget) : null,
          foodPctBudget: bud?.foodPct ?? null,
          foodPctActual: c?.netSale ? c.foodPct : null,
        });
      }
    }
    const sum = (k: string) => round2(rows.reduce((t, r: any) => t + (r[k] || 0), 0));
    return {
      key: 'budget-vs-actual',
      title: 'Labor & Food Budget vs Actual',
      subtitle: `${from.label.slice(0, 3)} to ${to.label.slice(0, 3)} · ${stores.length === 1 ? storeLabel(stores[0]) : 'All visible stores'}`,
      columns: [
        { key: 'week', label: 'Week' },
        { key: 'store', label: 'Store' },
        { key: 'projectedSales', label: 'Projected Sales', type: 'money' },
        { key: 'actualSales', label: 'Actual Sales', type: 'money' },
        { key: 'salesVariance', label: 'Sales Var.', type: 'money' },
        { key: 'laborBudget', label: 'Labor Budget', type: 'money' },
        { key: 'scheduledLabor', label: 'Scheduled Labor', type: 'money' },
        { key: 'actualLabor', label: 'Actual Labor', type: 'money' },
        { key: 'laborVariance', label: 'Labor Var.', type: 'money' },
        { key: 'laborPctBudget', label: 'Labor % Budget', type: 'pct' },
        { key: 'laborPctActual', label: 'Labor % Actual', type: 'pct' },
        { key: 'foodBudget', label: 'Food Budget', type: 'money' },
        { key: 'actualFood', label: 'Actual Food Cost', type: 'money' },
        { key: 'foodVariance', label: 'Food Var.', type: 'money' },
        { key: 'foodPctBudget', label: 'Food % Budget', type: 'pct' },
        { key: 'foodPctActual', label: 'Food % Actual', type: 'pct' },
      ],
      rows,
      totals: {
        projectedSales: sum('projectedSales'),
        actualSales: sum('actualSales'),
        laborBudget: sum('laborBudget'),
        scheduledLabor: sum('scheduledLabor'),
        actualLabor: sum('actualLabor'),
        foodBudget: sum('foodBudget'),
        actualFood: sum('actualFood'),
      },
    };
  }

  /** The current sales forecast against recapped sales, per store and week. */
  private async forecastVsActual(user: any, q: Record<string, string>): Promise<ReportResult> {
    const { from, to, weeks } = await this.weekRange(q);
    const stores = await this.visibleStores(user, q.storeId);
    const where = { storeId: { in: stores.map((s) => s.id) }, weekId: { in: weeks.map((w) => w.id) } };
    const [forecasts, recaps] = await Promise.all([
      this.prisma.salesForecast.findMany({ where: { ...where, active: true } }),
      this.prisma.weeklyRecap.findMany({ where, select: { storeId: true, weekId: true, netSale: true } }),
    ]);
    const key = (x: { storeId: string; weekId: string }) => `${x.storeId}|${x.weekId}`;
    const actuals = new Map(recaps.map((r) => [key(r), r.netSale]));
    const byKey = new Map(forecasts.map((f) => [key(f), f]));
    const short = (label: string) => `${label.slice(0, 15)})`; // "W02 (01-07-2027)"
    const rows: any[] = [];
    for (const w of weeks) {
      for (const st of stores) {
        const k = `${st.id}|${w.id}`;
        const f = byKey.get(k);
        if (!f) continue;
        const actual = actuals.get(k) || null; // $0 means not entered yet
        rows.push({
          week: short(w.label),
          store: storeLabel(st),
          priorBase: f.priorBase,
          conservative: f.conservative,
          base: f.base,
          optimistic: f.optimistic,
          selected: f.selected,
          actual,
          variance: actual === null ? null : round2(actual - f.selected),
          variancePct: actual === null ? null : round2(((actual - f.selected) / f.selected) * 100),
        });
      }
    }
    const totals = Object.fromEntries(
      ['priorBase', 'conservative', 'base', 'optimistic', 'selected', 'actual', 'variance'].map((k) => [
        k,
        round2(rows.reduce((t, r) => t + (r[k] || 0), 0)),
      ]),
    );
    return {
      key: 'forecast-vs-actual',
      title: 'Sales Forecast vs Actual',
      subtitle: `${short(from.label)} to ${short(to.label)} · ${stores.length === 1 ? storeLabel(stores[0]) : 'All visible stores'} · variance is actual less Selected, for weeks with recapped sales`,
      columns: [
        { key: 'week', label: 'Week' },
        { key: 'store', label: 'Store' },
        { key: 'priorBase', label: 'Prior Year Base', type: 'money' },
        { key: 'conservative', label: 'Conservative', type: 'money' },
        { key: 'base', label: 'Base', type: 'money' },
        { key: 'optimistic', label: 'Optimistic', type: 'money' },
        { key: 'selected', label: 'Selected', type: 'money' },
        { key: 'actual', label: 'Actual Sales', type: 'money' },
        { key: 'variance', label: 'Variance', type: 'money' },
        { key: 'variancePct', label: 'Variance %', type: 'pct' },
      ],
      rows,
      totals,
    };
  }
}
