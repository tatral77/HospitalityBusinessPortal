import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { InventoryService } from '../inventory/inventory.service';
import { AttachmentsService, UploadedFileLike } from '../files/attachments.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ParsedInvoice, normalizeDate, parseInvoiceCsv, parseInvoiceText } from './invoice-parser';

// pdf-parse's index file runs a self-test when imported; load the library entry directly.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse: (buf: Buffer) => Promise<{ text: string }> = require('pdf-parse/lib/pdf-parse.js');

export const INVOICE_STATUSES = ['UPLOADED', 'REVIEWED', 'POSTED', 'PAID', 'VOID'] as const;
const COUNTS_IN_RECAP = ['POSTED', 'PAID'];

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function addDays(d: Date, days: number) {
  return new Date(d.getTime() + days * 86400000);
}

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly inventory: InventoryService,
    private readonly attachments: AttachmentsService,
    private readonly notifications: NotificationsService,
  ) {}

  private include = {
    store: { select: { id: true, storeNo: true, city: true, state: true } },
    week: { select: { id: true, label: true, weekNo: true, year: true } },
    vendor: { select: { id: true, name: true, termsDays: true } },
    lines: { include: { item: true } },
  };

  async list(user: any, q: { storeId?: string; status?: string; vendor?: string; from?: string; to?: string }) {
    const visible = this.auth.getVisibleStoreIds(user);
    const where: any = {};
    if (q.storeId && q.storeId !== 'ALL') {
      this.auth.assertStoreAccess(user, q.storeId);
      where.storeId = q.storeId;
    } else if (visible !== 'ALL') {
      where.storeId = { in: visible };
    }
    if (q.status && q.status !== 'ALL') where.status = q.status;
    if (q.vendor) where.vendorName = { contains: q.vendor, mode: 'insensitive' };
    if (q.from || q.to) {
      where.date = {
        ...(q.from ? { gte: new Date(q.from + 'T00:00:00.000Z') } : {}),
        ...(q.to ? { lte: new Date(q.to + 'T23:59:59.999Z') } : {}),
      };
    }
    const rows = await this.prisma.vendorInvoice.findMany({
      where,
      include: { store: this.include.store, week: this.include.week, vendor: this.include.vendor, _count: { select: { lines: true } } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 500,
    });
    return rows;
  }

  async get(user: any, id: string) {
    const inv = await this.prisma.vendorInvoice.findUnique({ where: { id }, include: this.include });
    if (!inv) throw new NotFoundException('Invoice not found.');
    this.auth.assertStoreAccess(user, inv.storeId);
    const [attachments, variance] = await Promise.all([
      this.attachments.list(user, 'VENDOR_INVOICE', id),
      this.priceVariance(inv),
    ]);
    return { ...inv, attachments, priceVariance: variance };
  }

  /** Compare each line's unit price against the item master case price. */
  private priceVariance(inv: any, thresholdPct = 2) {
    const rows = [];
    for (const l of inv.lines || []) {
      if (!l.item || !(l.item.casePrice > 0) || !(l.unitPrice > 0)) continue;
      const diff = round2(l.unitPrice - l.item.casePrice);
      const pct = round2((diff / l.item.casePrice) * 100);
      rows.push({
        lineId: l.id,
        vendorItemNo: l.vendorItemNo || l.item.vendorItemNo,
        description: l.description || l.item.description,
        invoicePrice: l.unitPrice,
        masterPrice: l.item.casePrice,
        previousPrice: l.item.previousCasePrice,
        diff,
        pct,
        flagged: Math.abs(pct) > thresholdPct,
        qtyShipped: l.qtyShipped,
        dollarImpact: round2(diff * (l.qtyShipped || 0)),
      });
    }
    const flagged = rows.filter((r) => r.flagged);
    return {
      thresholdPct,
      lines: rows,
      flaggedCount: flagged.length,
      totalDollarImpact: round2(flagged.reduce((a, r) => a + r.dollarImpact, 0)),
    };
  }

  /** Upload a PDF or CSV invoice; it is parsed, matched to items and held for review. */
  async upload(
    user: any,
    file: UploadedFileLike,
    dto: { storeId: string; vendorName?: string; invoiceNo?: string; date?: string; termsDays?: string | number },
  ) {
    if (!dto.storeId) throw new BadRequestException('storeId is required.');
    this.auth.assertStoreAccess(user, dto.storeId);
    this.attachments.validateFile(file);

    const isPdf = (file.mimetype || '').includes('pdf') || /\.pdf$/i.test(file.originalname);
    const isCsv = /csv|excel/.test(file.mimetype || '') || /\.csv$/i.test(file.originalname);
    if (!isPdf && !isCsv) throw new BadRequestException('Upload a PDF or CSV invoice.');

    let parsed: ParsedInvoice;
    if (isPdf) {
      let text = '';
      try {
        text = (await pdfParse(file.buffer)).text || '';
      } catch (e: any) {
        throw new BadRequestException(`Could not read the PDF: ${e?.message || 'unreadable file'}.`);
      }
      if (!text.trim()) {
        throw new BadRequestException('The PDF has no readable text (it may be a scanned image). Enter the invoice manually.');
      }
      parsed = parseInvoiceText(text);
    } else {
      parsed = parseInvoiceCsv(file.buffer.toString('utf8'));
    }

    const vendorName = (dto.vendorName || parsed.vendorName || '').trim();
    const invoiceNo = (dto.invoiceNo || parsed.invoiceNo || '').trim().toUpperCase();
    const date = normalizeDate(dto.date || '') || parsed.date;
    if (!vendorName) throw new BadRequestException('Vendor could not be detected — choose the vendor and upload again.');
    if (!invoiceNo) throw new BadRequestException('Invoice number could not be read — enter it and upload again.');
    if (!date) throw new BadRequestException('Invoice date could not be read — enter it and upload again.');

    const dup = await this.prisma.vendorInvoice.findFirst({
      where: { storeId: dto.storeId, invoiceNo, vendorName: { equals: vendorName, mode: 'insensitive' } },
    });
    if (dup) {
      throw new BadRequestException(`Invoice ${invoiceNo} from ${vendorName} was already recorded for this store (status ${dup.status}).`);
    }

    const vendor = await this.prisma.vendor.findFirst({ where: { name: { equals: vendorName, mode: 'insensitive' } } });
    const termsDays = dto.termsDays !== undefined && dto.termsDays !== '' ? Math.max(0, Number(dto.termsDays) || 0) : vendor?.termsDays ?? 14;

    // Match lines to the item master by vendor item number.
    const itemNos = parsed.lines.map((l) => l.vendorItemNo).filter(Boolean) as string[];
    const items = itemNos.length
      ? await this.prisma.item.findMany({ where: { vendorItemNo: { in: itemNos } } })
      : [];
    const itemByNo = new Map(items.map((i) => [i.vendorItemNo, i]));
    const warnings = [...parsed.warnings];
    let foodAmount = 0;
    let unmatched = 0;
    const lineData = parsed.lines.map((l) => {
      const item = l.vendorItemNo ? itemByNo.get(l.vendorItemNo) : undefined;
      if (!item) unmatched++;
      if (!item || item.category !== 'NON_FOOD') foodAmount += l.extended;
      return {
        itemId: item?.id || null,
        vendorItemNo: l.vendorItemNo,
        description: l.description,
        qtyOrdered: l.qtyOrdered,
        qtyShipped: l.qtyShipped,
        unitPrice: l.unitPrice,
        extended: l.extended,
      };
    });
    if (unmatched) warnings.push(`${unmatched} line(s) did not match an item in the order guide; they are counted as food.`);

    const total = round2(parsed.total ?? 0);
    if (!(total > 0)) warnings.push('Total is $0.00 — enter the correct total before posting.');
    foodAmount = parsed.lines.length ? round2(Math.min(Math.abs(foodAmount), total)) : total;
    const invDate = new Date(date + 'T12:00:00.000Z');
    const week = await this.prisma.dennysWeek.findFirst({
      where: { startsAt: { lte: new Date(date + 'T23:59:59.999Z') }, endsAt: { gte: new Date(date + 'T00:00:00.000Z') } },
    });

    const created = await this.prisma.vendorInvoice.create({
      data: {
        storeId: dto.storeId,
        weekId: week?.id || null,
        vendorName,
        vendorId: vendor?.id || null,
        invoiceNo,
        poNumber: parsed.poNumber,
        date: invDate,
        type: parsed.isCredit ? 'CREDIT' : 'INVOICE',
        reasonCode: parsed.isCredit ? 'Shortage' : null,
        total,
        foodAmount,
        nonFoodAmount: round2(total - foodAmount),
        fileName: file.originalname,
        syncedToRecap: false,
        status: 'UPLOADED',
        source: isPdf ? 'PDF_UPLOAD' : 'CSV_UPLOAD',
        termsDays,
        dueDate: addDays(invDate, termsDays),
        parseWarnings: warnings,
        lines: { create: lineData },
      },
      include: this.include,
    });

    await this.attachments.store(user, 'VENDOR_INVOICE', created.id, dto.storeId, file);
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'VENDOR_INVOICE',
      objectId: created.id,
      action: 'UPLOAD_INVOICE',
      newValue: { invoiceNo, vendorName, total, lines: lineData.length, warnings },
    });
    await this.notifications.notifyRoles(
      [Role.ACCOUNTANT],
      dto.storeId,
      {
        type: 'INVOICE_UPLOADED',
        title: `Invoice ${invoiceNo} uploaded for review`,
        body: `${user.name} uploaded ${vendorName} invoice ${invoiceNo} ($${total.toFixed(2)}) for #${created.store.storeNo}.${warnings.length ? ` ${warnings.length} item(s) need checking.` : ''}`,
        link: '/portal?tab=PAYABLES',
      },
      { excludeUserId: user.id },
    );
    return this.get(user, created.id);
  }

  /** Header edits are allowed until an invoice is posted. */
  async update(
    user: any,
    id: string,
    dto: { vendorName?: string; invoiceNo?: string; date?: string; total?: number; foodAmount?: number; termsDays?: number; poNumber?: string; type?: string; reasonCode?: string },
  ) {
    const inv = await this.prisma.vendorInvoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice not found.');
    this.auth.assertStoreAccess(user, inv.storeId);
    if (!['UPLOADED', 'REVIEWED'].includes(inv.status)) {
      throw new BadRequestException(`A ${inv.status} invoice cannot be edited.`);
    }
    const data: any = {};
    if (dto.vendorName !== undefined) data.vendorName = dto.vendorName.trim();
    if (dto.invoiceNo !== undefined) data.invoiceNo = dto.invoiceNo.trim().toUpperCase();
    if (dto.poNumber !== undefined) data.poNumber = dto.poNumber.trim() || null;
    if (dto.type !== undefined) {
      if (!['INVOICE', 'CREDIT'].includes(dto.type)) throw new BadRequestException('Type must be INVOICE or CREDIT.');
      data.type = dto.type;
    }
    if (dto.reasonCode !== undefined) data.reasonCode = dto.reasonCode || null;
    const total = dto.total !== undefined ? round2(Number(dto.total)) : inv.total;
    const food = dto.foodAmount !== undefined ? round2(Number(dto.foodAmount)) : inv.foodAmount;
    if (!(total > 0)) throw new BadRequestException('Total must be greater than $0.00.');
    if (food < 0 || food > total) throw new BadRequestException('Food amount must be between $0 and the total.');
    data.total = total;
    data.foodAmount = food;
    data.nonFoodAmount = round2(total - food);
    let date = inv.date;
    if (dto.date !== undefined) {
      const d = normalizeDate(dto.date);
      if (!d) throw new BadRequestException('Date must be YYYY-MM-DD or MM/DD/YYYY.');
      date = new Date(d + 'T12:00:00.000Z');
      data.date = date;
      const week = await this.prisma.dennysWeek.findFirst({
        where: { startsAt: { lte: new Date(d + 'T23:59:59.999Z') }, endsAt: { gte: new Date(d + 'T00:00:00.000Z') } },
      });
      data.weekId = week?.id || null;
    }
    const terms = dto.termsDays !== undefined ? Math.max(0, Number(dto.termsDays) || 0) : inv.termsDays;
    data.termsDays = terms;
    data.dueDate = addDays(date, terms);
    await this.prisma.vendorInvoice.update({ where: { id }, data });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'VENDOR_INVOICE',
      objectId: id,
      action: 'EDIT_INVOICE',
      oldValue: { invoiceNo: inv.invoiceNo, total: inv.total, foodAmount: inv.foodAmount, date: inv.date },
      newValue: dto,
    });
    return this.get(user, id);
  }

  private async transition(user: any, id: string, from: string[], to: string, action: string, extra: any = {}) {
    const inv = await this.prisma.vendorInvoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice not found.');
    this.auth.assertStoreAccess(user, inv.storeId);
    if (!from.includes(inv.status)) {
      throw new BadRequestException(`Invoice is ${inv.status}; it must be ${from.join(' or ')} to ${action.toLowerCase().replace(/_/g, ' ')}.`);
    }
    const updated = await this.prisma.vendorInvoice.update({ where: { id }, data: { status: to, ...extra } });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'VENDOR_INVOICE',
      objectId: id,
      action,
      oldValue: { status: inv.status },
      newValue: { status: to, ...extra },
    });
    return { before: inv, after: updated };
  }

  async markReviewed(user: any, id: string) {
    await this.transition(user, id, ['UPLOADED'], 'REVIEWED', 'REVIEW_INVOICE', {
      reviewedById: user.id,
      reviewedAt: new Date(),
    });
    return this.get(user, id);
  }

  /** Posting makes the invoice count in the weekly recap and food cost. */
  async post(user: any, id: string) {
    const inv = await this.prisma.vendorInvoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice not found.');
    if (!(inv.total > 0)) throw new BadRequestException('Enter a total greater than $0.00 before posting.');
    if (!inv.weekId) throw new BadRequestException('The invoice date does not fall in a Denny\'s week on the calendar.');
    const recap = await this.prisma.weeklyRecap.findUnique({ where: { storeId_weekId: { storeId: inv.storeId, weekId: inv.weekId } } });
    if (recap?.status === 'LOCKED') {
      throw new BadRequestException('That week is LOCKED. Reopen the week before posting invoices into it.');
    }
    const { after } = await this.transition(user, id, ['UPLOADED', 'REVIEWED'], 'POSTED', 'POST_INVOICE', {
      postedById: user.id,
      postedAt: new Date(),
      syncedToRecap: true,
      ...(inv.status === 'UPLOADED' ? { reviewedById: user.id, reviewedAt: new Date() } : {}),
    });
    await this.inventory.syncWeekInvoicesToRecap(after.storeId, after.weekId as string, user);
    return this.get(user, id);
  }

  async pay(user: any, id: string, dto: { paymentMethod: string; paymentRef?: string; paidOn?: string }) {
    if (!dto?.paymentMethod?.trim()) throw new BadRequestException('Payment method is required.');
    await this.transition(user, id, ['POSTED'], 'PAID', 'PAY_INVOICE', {
      paidById: user.id,
      paidAt: dto.paidOn ? new Date(dto.paidOn + 'T12:00:00.000Z') : new Date(),
      paymentMethod: dto.paymentMethod.trim(),
      paymentRef: dto.paymentRef?.trim() || null,
    });
    return this.get(user, id);
  }

  async void(user: any, id: string, dto: { reason: string }) {
    if (!dto?.reason?.trim()) throw new BadRequestException('A reason is required to void an invoice.');
    const inv = await this.prisma.vendorInvoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice not found.');
    if (inv.weekId && COUNTS_IN_RECAP.includes(inv.status)) {
      const recap = await this.prisma.weeklyRecap.findUnique({ where: { storeId_weekId: { storeId: inv.storeId, weekId: inv.weekId } } });
      if (recap?.status === 'LOCKED') {
        throw new BadRequestException('That week is LOCKED. Reopen the week before voiding a posted invoice.');
      }
    }
    await this.transition(user, id, ['UPLOADED', 'REVIEWED', 'POSTED', 'PAID'], 'VOID', 'VOID_INVOICE', {
      voidedById: user.id,
      voidedAt: new Date(),
      voidReason: dto.reason.trim(),
      syncedToRecap: false,
    });
    if (inv.weekId && COUNTS_IN_RECAP.includes(inv.status)) {
      await this.inventory.syncWeekInvoicesToRecap(inv.storeId, inv.weekId, user);
    }
    return this.get(user, id);
  }

  /** Unpaid posted invoices by vendor, bucketed by days past due. */
  async apAging(user: any, q: { storeId?: string; asOf?: string }) {
    const visible = this.auth.getVisibleStoreIds(user);
    const where: any = { status: 'POSTED' };
    if (q.storeId && q.storeId !== 'ALL') {
      this.auth.assertStoreAccess(user, q.storeId);
      where.storeId = q.storeId;
    } else if (visible !== 'ALL') {
      where.storeId = { in: visible };
    }
    const asOf = q.asOf ? new Date(q.asOf + 'T23:59:59.999Z') : new Date();
    const invoices = await this.prisma.vendorInvoice.findMany({
      where,
      include: { store: { select: { storeNo: true, city: true } } },
      orderBy: { date: 'asc' },
    });
    const buckets = ['current', 'd1_30', 'd31_60', 'd61_90', 'd90_plus'] as const;
    const empty = () => ({ current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0, total: 0 });
    const byVendor = new Map<string, any>();
    const totals = empty();
    const detail = [];
    for (const inv of invoices) {
      const sign = inv.type === 'CREDIT' ? -1 : 1;
      const amount = round2(sign * inv.total);
      const due = inv.dueDate || addDays(inv.date, inv.termsDays ?? 14);
      const daysPastDue = Math.floor((asOf.getTime() - due.getTime()) / 86400000);
      const bucket =
        daysPastDue <= 0 ? 'current' : daysPastDue <= 30 ? 'd1_30' : daysPastDue <= 60 ? 'd31_60' : daysPastDue <= 90 ? 'd61_90' : 'd90_plus';
      const v = byVendor.get(inv.vendorName) || { vendorName: inv.vendorName, invoiceCount: 0, ...empty() };
      v[bucket] = round2(v[bucket] + amount);
      v.total = round2(v.total + amount);
      v.invoiceCount++;
      byVendor.set(inv.vendorName, v);
      totals[bucket] = round2(totals[bucket] + amount);
      totals.total = round2(totals.total + amount);
      detail.push({
        id: inv.id,
        vendorName: inv.vendorName,
        invoiceNo: inv.invoiceNo,
        store: `#${inv.store.storeNo} ${inv.store.city}`,
        date: inv.date,
        dueDate: due,
        daysPastDue: Math.max(0, daysPastDue),
        bucket,
        amount,
      });
    }
    return {
      asOf: asOf.toISOString().slice(0, 10),
      buckets,
      vendors: Array.from(byVendor.values()).sort((a, b) => b.total - a.total),
      totals,
      invoices: detail,
    };
  }
}
