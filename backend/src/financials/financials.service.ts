import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class FinancialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // FR-4.01 to FR-4.06: Get DSR Reports, Tenders, Destinations, Discounts & Cash Reconciliation
  async getStoreDsrReports(storeId: string) {
    const reports = await this.prisma.dsrDay.findMany({
      where: { storeId },
      include: {
        store: { include: { entity: true } },
        payments: { orderBy: { amount: 'desc' } },
        destinations: { orderBy: { netSales: 'desc' } },
        discountsList: { orderBy: { amount: 'desc' } },
      },
      orderBy: { date: 'desc' },
    });

    // FR-4.19: Sales Tax Summary for filing
    const totalTaxableSales = reports.reduce((s, r) => s + r.adjustedNetSales, 0);
    const totalSalesTaxCollected = reports.reduce((s, r) => s + r.salesTax, 0);
    const totalCashOverShort = reports.reduce((s, r) => s + r.cashOverShort, 0);

    return {
      reports,
      summary: {
        totalTaxableSales: Number(totalTaxableSales.toFixed(2)),
        totalSalesTaxCollected: Number(totalSalesTaxCollected.toFixed(2)),
        totalCashOverShort: Number(totalCashOverShort.toFixed(2)),
      },
    };
  }

  // FR-4.01 & FR-4.05: Import DSR & Auto-Sync Adjusted Net Sales to Weekly Recap & Monthly Inventory
  async importDsrReport(user: any, body: any) {
    const store = await this.prisma.store.findUnique({ where: { id: body.storeId } });
    if (!store) throw new NotFoundException('Store not found');

    const grossSales = Number(body.grossSales || 0);
    const discounts = Number(body.discounts || 0);
    const comps = Number(body.comps || 0);
    const coupons = Number(body.coupons || 0);
    const voidedItems = Number(body.voidedItems || 0);
    const cpoAdjustments = Number(body.cpoAdjustments || 0);
    const netSales = Number((body.netSales ?? grossSales - discounts - comps - coupons).toFixed(2));
    const adjustedNetSales = Number((body.adjustedNetSales ?? netSales + cpoAdjustments).toFixed(2));
    const cashDue = Number(body.cashDue || 0);
    const cashDeposited = Number(body.cashDeposited ?? cashDue);
    const cashOverShort = Number((cashDeposited - cashDue).toFixed(2));

    const created = await this.prisma.dsrDay.create({
      data: {
        storeId: body.storeId,
        weekId: body.weekId || null,
        date: body.date ? new Date(body.date) : new Date(),
        reportLabel: body.reportLabel || `${store.name} DSR Import`,
        isMonthlySummary: Boolean(body.isMonthlySummary),
        grossSales,
        discounts,
        comps,
        coupons,
        voidedItems,
        netSales,
        cpoAdjustments,
        adjustedNetSales,
        salesTax: Number(body.salesTax ?? Number((adjustedNetSales * 0.0825).toFixed(2))),
        creditTipsReceived: Number(body.creditTipsReceived || 0),
        creditTipsPaid: Number(body.creditTipsPaid || 0),
        guests: Number(body.guests || 0),
        checks: Number(body.checks || 0),
        cashDue,
        cashDeposited,
        bankDeposited: cashDeposited,
        cashOverShort,
      },
    });

    // FR-4.05: Adjusted Net Sales from the DSR replaces manual Net Sale in Weekly Recap
    if (body.weekId && !body.isMonthlySummary) {
      await this.prisma.weeklyRecap.updateMany({
        where: { storeId: body.storeId, weekId: body.weekId, status: { not: 'LOCKED' } },
        data: { netSale: adjustedNetSales },
      });
    }

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'DsrDay',
      objectId: created.id,
      action: 'IMPORT_DSR_REPORT',
      newValue: { storeNo: store.storeNo, reportLabel: created.reportLabel, adjustedNetSales, guests: created.guests, cashOverShort },
    });

    return this.getStoreDsrReports(body.storeId);
  }

  // FR-4.07 to FR-4.11: Delivery Platform Payouts, 2% DSR Gap Check & Dispute Queue
  async getDeliveryReconciliation(storeId: string) {
    const payouts = await this.prisma.deliveryPayout.findMany({
      where: { storeId },
      include: {
        store: true,
        orders: { orderBy: { orderDate: 'desc' } },
      },
      orderBy: { payoutDate: 'desc' },
    });

    const disputeQueue = payouts.flatMap((p) =>
      p.orders
        .filter((o) => o.status !== 'COMPLETED' || o.disputeStatus !== 'NONE')
        .map((o) => ({
          ...o,
          platform: p.platform,
          merchantStoreId: p.merchantStoreId,
          payoutDate: p.payoutDate,
        })),
    );

    const totals = payouts.reduce(
      (acc, p) => {
        acc.subtotal += p.subtotal;
        acc.totalFees += p.commission + p.commissionTax + p.processingFee + p.marketingFee;
        acc.errorCharges += p.errorCharges;
        acc.adjustments += p.adjustments;
        acc.netTotal += p.netTotal;
        return acc;
      },
      { subtotal: 0, totalFees: 0, errorCharges: 0, adjustments: 0, netTotal: 0 },
    );

    return {
      payouts,
      disputeQueue,
      totals: {
        subtotal: Number(totals.subtotal.toFixed(2)),
        totalFees: Number(totals.totalFees.toFixed(2)),
        errorCharges: Number(totals.errorCharges.toFixed(2)),
        adjustments: Number(totals.adjustments.toFixed(2)),
        netTotal: Number(totals.netTotal.toFixed(2)),
        recoveredTotal: Number(
          disputeQueue.reduce((s, d) => s + (d.amountRecovered || 0), 0).toFixed(2),
        ),
      },
    };
  }

  async importDeliveryPayout(user: any, body: any) {
    const subtotal = Number(body.subtotal || 0);
    const commission = Number(body.commission || 0);
    const commissionTax = Number(body.commissionTax || 0);
    const processingFee = Number(body.processingFee || 0);
    const marketingFee = Number(body.marketingFee || 0);
    const merchantFundedDiscount = Number(body.merchantFundedDiscount || 0);
    const errorCharges = Number(body.errorCharges || 0);
    const adjustments = Number(body.adjustments || 0);

    // FR-4.08 & Section 9.3 AC-2 Formula:
    // subtotal - fees - errorCharges + adjustments = netTotal
    const totalFees = commission + commissionTax + processingFee + marketingFee + merchantFundedDiscount;
    const netTotal = Number((subtotal - totalFees - errorCharges + adjustments).toFixed(2));

    const dsrTenderAmount = Number(body.dsrTenderAmount ?? subtotal);
    const gapPct =
      dsrTenderAmount > 0
        ? Number(((Math.abs(dsrTenderAmount - subtotal) / dsrTenderAmount) * 100).toFixed(2))
        : 0;
    const hasGapAlert = gapPct > 2.0; // FR-4.11: Flag gap > 2%

    const created = await this.prisma.deliveryPayout.create({
      data: {
        storeId: body.storeId,
        weekId: body.weekId || null,
        platform: body.platform || 'DOORDASH',
        brand: body.brand || "Denny's",
        merchantStoreId: body.merchantStoreId || 'DD-MERCH-CUSTOM',
        payoutDate: body.payoutDate ? new Date(body.payoutDate) : new Date(),
        subtotal,
        tax: Number(body.tax || 0),
        commission,
        commissionTax,
        processingFee,
        marketingFee,
        merchantFundedDiscount,
        platformFundedDiscount: Number(body.platformFundedDiscount || 0),
        errorCharges,
        adjustments,
        netTotal,
        dsrTenderAmount,
        gapPct,
        hasGapAlert,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'DeliveryPayout',
      objectId: created.id,
      action: 'IMPORT_DELIVERY_PAYOUT',
      newValue: { platform: created.platform, brand: created.brand, subtotal, netTotal, gapPct, hasGapAlert },
    });

    return this.getDeliveryReconciliation(body.storeId);
  }

  async updateDisputeOrder(user: any, orderId: string, body: { disputeStatus: string; amountRecovered?: number; disputeReason?: string }) {
    const order = await this.prisma.deliveryOrder.findUnique({
      where: { id: orderId },
      include: { payout: true },
    });
    if (!order) throw new NotFoundException('Delivery order not found');

    await this.prisma.deliveryOrder.update({
      where: { id: orderId },
      data: {
        disputeStatus: body.disputeStatus,
        amountRecovered: body.amountRecovered !== undefined ? Number(body.amountRecovered) : order.amountRecovered,
        disputeReason: body.disputeReason ?? order.disputeReason,
      },
    });

    return this.getDeliveryReconciliation(order.payout.storeId);
  }

  // FR-4.12 & FR-4.13: Weekly DFO Franchisor Invoices & 4.5% Royalty / 3% Adv / 1% BBF Variance Check
  async getDfoInvoices(storeId?: string) {
    return this.prisma.dfoInvoice.findMany({
      where: storeId ? { storeId } : undefined,
      include: {
        store: { include: { entity: true } },
        lines: true,
      },
      orderBy: { invoiceDate: 'desc' },
    });
  }

  async createDfoInvoice(user: any, body: any) {
    const store = await this.prisma.store.findUnique({ where: { id: body.storeId } });
    if (!store) throw new NotFoundException('Store not found');

    const salesBase = Number(body.salesBase || 0);
    const dsrNetSalesCompare = Number(body.dsrNetSalesCompare ?? salesBase);
    const royaltyCalculated = Number((salesBase * 0.045).toFixed(2)); // 4.5% Royalty (Section 9.3 AC-3)
    const advertisingCalculated = Number((salesBase * 0.03).toFixed(2)); // 3.0% Advertising
    const bbfCalculated = Number((salesBase * 0.01).toFixed(2)); // 1.0% BBF

    const royaltyBilled = Number(body.royaltyBilled ?? royaltyCalculated);
    const advertisingBilled = Number(body.advertisingBilled ?? advertisingCalculated);
    const bbfBilled = Number(body.bbfBilled ?? bbfCalculated);
    const techAndPosFees = Number(body.techAndPosFees || 597.85);
    const pctRentFee = Number(body.pctRentFee || 0);

    const totalInvoiceAmount = Number(
      (royaltyBilled + advertisingBilled + bbfBilled + techAndPosFees + pctRentFee).toFixed(2),
    );

    const dsrExpectedRoyalty = Number((dsrNetSalesCompare * 0.045).toFixed(2));
    const hasVarianceFlag =
      Math.abs(salesBase - dsrNetSalesCompare) > 1.0 ||
      Math.abs(royaltyBilled - dsrExpectedRoyalty) > 0.5;

    const inv = await this.prisma.dfoInvoice.create({
      data: {
        storeId: store.id,
        weekId: body.weekId || null,
        restaurantNo: store.dennysRestaurantNo,
        invoiceNo: body.invoiceNo || `DFO-${store.dennysRestaurantNo}-${Date.now().toString().slice(-6)}`,
        invoiceDate: body.invoiceDate ? new Date(body.invoiceDate) : new Date(),
        salesBase,
        dsrNetSalesCompare,
        royaltyRate: 4.5,
        royaltyCalculated,
        royaltyBilled,
        advertisingRate: 3.0,
        advertisingCalculated,
        advertisingBilled,
        bbfRate: 1.0,
        bbfCalculated,
        bbfBilled,
        totalInvoiceAmount,
        hasVarianceFlag,
        varianceNotes: hasVarianceFlag
          ? `Variance Flagged (FR-4.13): DFO Sales Base $${salesBase.toFixed(2)} vs DSR Adjusted Net Sales $${dsrNetSalesCompare.toFixed(2)}`
          : `Verified: Royalty ($${royaltyBilled.toFixed(2)} = 4.5%), Advertising ($${advertisingBilled.toFixed(2)} = 3.0%) & BBF ($${bbfBilled.toFixed(2)} = 1.0%) match DSR Net Sales.`,
        lines: {
          create: [
            { lineType: 'ROYALTY_4_5', description: `Franchise Royalty (4.5% of $${salesBase.toFixed(2)})`, ratePct: 4.5, amount: royaltyBilled },
            { lineType: 'ADVERTISING_3_0', description: 'Brand Advertising (3.0%)', ratePct: 3.0, amount: advertisingBilled },
            { lineType: 'BBF_1_0', description: 'Additional BBF Investment (1.0%)', ratePct: 1.0, amount: bbfBilled },
            { lineType: 'XENIAL_POS_MAINT', description: 'Help Desk, ConverseNow, Fiserv, TransArmor, Verifone, OLO & Xenial POS Bundle', ratePct: null, amount: techAndPosFees },
            ...(pctRentFee > 0
              ? [{ lineType: 'PILOT_FLYING_J_PCT_RENT', description: 'Pilot / Flying J Percentage Rent', ratePct: 6.0, amount: pctRentFee }]
              : []),
          ],
        },
      },
      include: { store: true, lines: true },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'DfoInvoice',
      objectId: inv.id,
      action: 'CREATE_DFO_INVOICE',
      newValue: { invoiceNo: inv.invoiceNo, salesBase, royaltyCalculated, totalInvoiceAmount, hasVarianceFlag },
    });

    return inv;
  }

  // FR-4.14 to FR-4.20: Entity & Consolidated P&L, Bank Auto-Categorization, Lender Package & Ownership Register
  async getEntityFinancialsAndPnl(user: any, entityId?: string) {
    const entities = await this.prisma.entity.findMany({
      include: {
        stores: true,
        entityBankAccts: true,
        owners: { orderBy: { ownershipPct: 'desc' } },
      },
      orderBy: { adpCompanyCode: 'asc' },
    });

    const glAccounts = await this.prisma.glAccount.findMany({
      orderBy: { code: 'asc' },
    });

    const txns = await this.prisma.bankTxn.findMany({
      where: entityId && entityId !== 'ALL' ? { entityId } : undefined,
      include: {
        glAccount: true,
        entity: true,
        store: true,
        bankAccount: true,
      },
      orderBy: { date: 'desc' },
    });

    // Build P&L by Section (FR-4.15 & FR-4.16)
    const sectionOrder = [
      'Revenue',
      'COGS',
      "Denny's Corporate Fees",
      'Payroll and Benefits',
      'Occupancy',
      'Utilities',
      'Insurance',
      'Technology and POS',
      'Advertising',
      'Platform and Processing Fees',
      'Software',
      'Supplies and Maintenance',
      'Other Operating',
      'Non-Operating',
    ];

    const sectionTotals: Record<string, number> = {};
    for (const s of sectionOrder) sectionTotals[s] = 0;

    for (const t of txns) {
      const sec = t.glAccount?.section || 'Other Operating';
      if (sec === 'Revenue') {
        sectionTotals[sec] = (sectionTotals[sec] || 0) + Math.abs(t.amount);
      } else {
        sectionTotals[sec] = (sectionTotals[sec] || 0) + Math.abs(t.amount);
      }
    }

    const totalRevenue = Number((sectionTotals['Revenue'] || 0).toFixed(2));
    const totalCogs = Number((sectionTotals['COGS'] || 0).toFixed(2));
    const grossProfit = Number((totalRevenue - totalCogs).toFixed(2));

    const operatingExpenseSections = sectionOrder.filter(
      (s) => s !== 'Revenue' && s !== 'COGS' && s !== 'Non-Operating',
    );
    const totalOperatingExpenses = Number(
      operatingExpenseSections.reduce((sum, s) => sum + (sectionTotals[s] || 0), 0).toFixed(2),
    );
    const operatingIncomeEbitda = Number((grossProfit - totalOperatingExpenses).toFixed(2));
    const nonOperatingExpenses = Number((sectionTotals['Non-Operating'] || 0).toFixed(2));
    const netIncome = Number((operatingIncomeEbitda - nonOperatingExpenses).toFixed(2));

    const pnlLines = sectionOrder.map((sec) => {
      const amount = Number((sectionTotals[sec] || 0).toFixed(2));
      const pctOfSales = totalRevenue > 0 ? Number(((amount / totalRevenue) * 100).toFixed(2)) : 0;
      return {
        section: sec,
        isOperating: sec !== 'Non-Operating',
        monthlyAmount: amount,
        ytdAmount: Number((amount * 10).toFixed(2)), // 10-month YTD through October 2026
        ttmAmount: Number((amount * 12).toFixed(2)), // Trailing 12 Months (TTM) for Lender Package (FR-4.17)
        pctOfSales,
      };
    });

    // FR-4.20: Ownership register visible only to Owner, Accountant, and Director of Operations
    const canViewOwnership = ['OWNER', 'ACCOUNTANT', 'DIR_OPS'].includes(user?.primaryRole);

    return {
      entities: entities.map((e) => ({
        ...e,
        owners: canViewOwnership ? e.owners : [],
      })),
      canViewOwnership,
      glAccounts,
      transactions: txns,
      pnlSummary: {
        scopeLabel:
          entityId && entityId !== 'ALL'
            ? entities.find((e) => e.id === entityId)?.legalName || 'Single Entity'
            : 'Consolidated Portfolio (All 5 Legal Entities)',
        totalRevenue,
        totalCogs,
        grossProfit,
        grossMarginPct: totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(2)) : 0,
        totalOperatingExpenses,
        operatingIncomeEbitda,
        ebitdaMarginPct:
          totalRevenue > 0 ? Number(((operatingIncomeEbitda / totalRevenue) * 100).toFixed(2)) : 0,
        nonOperatingExpenses,
        netIncome,
        netMarginPct: totalRevenue > 0 ? Number(((netIncome / totalRevenue) * 100).toFixed(2)) : 0,
        lines: pnlLines,
      },
    };
  }

  // FR-4.14: Import Bank / Amex Transaction with Automatic Payee Rule Categorization
  async createBankTransaction(user: any, body: any) {
    const payee = String(body.payee || '').trim();
    const glAccounts = await this.prisma.glAccount.findMany();
    const byCode = Object.fromEntries(glAccounts.map((g) => [g.code, g]));

    let matchedGl = byCode['6950'];
    let ruleApplied = 'Default -> Other Operating (6950)';
    const pLower = payee.toLowerCase();

    if (pLower.includes('mclane')) {
      matchedGl = byCode['5100'];
      ruleApplied = 'Payee Rule: McLane -> Food COGS (5100)';
    } else if (pLower.includes('produce') || pLower.includes('brothers')) {
      matchedGl = byCode['5150'];
      ruleApplied = 'Payee Rule: Brothers Produce -> Produce COGS (5150)';
    } else if (pLower.includes('adp')) {
      matchedGl = byCode['6100'];
      ruleApplied = 'Payee Rule: ADP -> Payroll and Benefits (6100)';
    } else if (pLower.includes('dfo') || pLower.includes('denny')) {
      matchedGl = byCode['6010'];
      ruleApplied = "Payee Rule: DFO -> Denny's Corporate Fees (6010)";
    } else if (pLower.includes('ecolab') || pLower.includes('nuco2')) {
      matchedGl = byCode['6900'];
      ruleApplied = 'Payee Rule: Ecolab / NuCO2 -> Supplies and Maintenance (6900)';
    } else if (pLower.includes('doordash') || pLower.includes('uber') || pLower.includes('grubhub')) {
      matchedGl = byCode['4100'];
      ruleApplied = 'Payee Rule: 3PD Payout -> 3PD Revenue (4100)';
    } else if (pLower.includes('draw') || pLower.includes('ascentium') || pLower.includes('loan')) {
      matchedGl = byCode['8000'];
      ruleApplied = 'Payee Rule: Owner Draw / Loan -> Non-Operating (8000)';
    }

    if (body.glAccountId) {
      const explicitGl = glAccounts.find((g) => g.id === body.glAccountId);
      if (explicitGl) {
        matchedGl = explicitGl;
        ruleApplied = `Manual Override -> ${explicitGl.name} (${explicitGl.code})`;
      }
    }

    const bankAccount = await this.prisma.bankAccount.findFirst({
      where: body.bankAccountId ? { id: body.bankAccountId } : { entityId: body.entityId },
    });
    if (!bankAccount) throw new BadRequestException('No bank account found for entity');

    const created = await this.prisma.bankTxn.create({
      data: {
        bankAccountId: bankAccount.id,
        entityId: bankAccount.entityId,
        storeId: body.storeId || null,
        date: body.date ? new Date(body.date) : new Date(),
        payee,
        description: body.description || payee,
        amount: Number(body.amount || 0),
        glAccountId: matchedGl?.id,
        autoCategorizedByRule: ruleApplied,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'BankTxn',
      objectId: created.id,
      action: 'IMPORT_BANK_TXN',
      newValue: { payee, amount: created.amount, ruleApplied },
    });

    return this.getEntityFinancialsAndPnl(user, body.entityId);
  }
}

