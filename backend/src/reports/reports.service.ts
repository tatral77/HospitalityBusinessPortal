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
}
