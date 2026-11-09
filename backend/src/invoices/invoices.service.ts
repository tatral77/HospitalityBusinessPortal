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
import { pdfToLayoutText } from './pdf-text.util';
import {
  MCLANE_EXCEPTION_REASONS,
  ParsedMcLaneInvoice,
  looksLikeMcLane,
  mclaneCostGroups,
  parseMcLaneText,
} from './mclane-parser';
import { ParsedProduceInvoice, parseProduceText } from './produce-parser';
import { invoiceSign, recapBucket } from './recap-bucket';

/** One shape for every parser's result, before it is saved. */
interface NormalizedInvoice {
  parser: 'MCLANE' | 'PRODUCE' | 'GENERIC_PDF' | 'CSV';
  source: 'PDF_UPLOAD' | 'CSV_UPLOAD';
  vendorName: string | null;
  invoiceNo: string | null;
  date: string | null; // YYYY-MM-DD invoice date
  deliveryDate: Date | null;
  dueDate: Date | null;
  termsDays: number | null;
  poNumber: string | null;
  customerNumber: string | null;
  type: 'INVOICE' | 'CREDIT';
  reasonCode: string | null;
  originalInvoiceNo: string | null;
  total: number | null;
  foodAmount: number | null; // null = derive from matched lines
  nonFoodAmount: number | null; // null = total - food - misc
  miscAmount: number;
  glSummary: any | null;
  lines: {
    lineNo: number | null;
    vendorItemNo: string | null;
    description: string;
    qtyOrdered: number;
    qtyShipped: number;
    unitOfMeasure: string | null;
    unitPrice: number;
    extended: number;
    exceptionCode: string | null;
    glCode: string | null;
    category: string | null; // FOOD, NON_FOOD, MISC
  }[];
  warnings: string[];
}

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
    lines: { include: { item: true }, orderBy: [{ lineNo: 'asc' as const }, { id: 'asc' as const }] },
  };

  /**
   * Invoices that belong to one store's Denny's week, with the totals that
   * flow into that week's recap (posted and paid invoices only).
   */
  async listForWeek(user: any, storeId: string, weekId: string) {
    this.auth.assertStoreAccess(user, storeId);
    const rows = await this.prisma.vendorInvoice.findMany({
      where: { storeId, weekId },
      include: { _count: { select: { lines: true } }, vendor: { select: { type: true } } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
    // Each invoice's effect on this week's recap: McLane / Produce, signed (credits negative),
    // or null when it does not feed the recap (not posted yet, voided, or another kind of vendor).
    const invoices = rows.map((i) => {
      const bucket = recapBucket(i.vendorName, i.vendor?.type);
      const posted = COUNTS_IN_RECAP.includes(i.status);
      const sign = invoiceSign(i.type);
      return {
        ...i,
        recapBucket: bucket,
        recapEffect:
          posted && bucket
            ? {
                total: bucket === 'MCLANE' ? round2(sign * i.total) : 0,
                food: round2(sign * i.foodAmount),
              }
            : null,
      };
    });
    const sum = (bucket: string, f: (e: { total: number; food: number }) => number) =>
      round2(invoices.filter((i) => i.recapBucket === bucket && i.recapEffect).reduce((a, i) => a + f(i.recapEffect!), 0));
    return {
      invoices,
      totals: {
        mclaneTotal: sum('MCLANE', (e) => e.total),
        mclaneFood: sum('MCLANE', (e) => e.food),
        produce: sum('PRODUCE', (e) => e.food),
        credits: round2(
          invoices.filter((i) => i.type === 'CREDIT' && i.recapEffect).reduce((a, i) => a + i.total, 0),
        ),
        notInRecap: invoices.filter((i) => !i.recapBucket && i.status !== 'VOID').length,
        awaitingReview: invoices.filter((i) => i.status === 'UPLOADED' || i.status === 'REVIEWED').length,
      },
    };
  }

  /**
   * Move an invoice to another Denny's week, or remove it from its week
   * (weekId = null). Posted/paid invoices are taken out of the old week's
   * recap and added to the new one. Locked weeks cannot change.
   */
  async assignWeek(user: any, id: string, dto: { weekId: string | null; reason?: string }) {
    const inv = await this.prisma.vendorInvoice.findUnique({ where: { id }, include: { week: true } });
    if (!inv) throw new NotFoundException('Invoice not found.');
    this.auth.assertStoreAccess(user, inv.storeId);
    if (inv.status === 'VOID') throw new BadRequestException('A voided invoice cannot be moved.');
    const newWeekId = dto.weekId || null;
    if (newWeekId === inv.weekId) throw new BadRequestException('The invoice is already in that week.');
    const counts = COUNTS_IN_RECAP.includes(inv.status);
    if (counts && !dto.reason?.trim()) {
      throw new BadRequestException('A reason is required to move or remove a posted invoice.');
    }

    let newWeek = null;
    if (newWeekId) {
      newWeek = await this.prisma.dennysWeek.findUnique({ where: { id: newWeekId } });
      if (!newWeek) throw new NotFoundException('Week not found.');
    }
    if (counts) {
      for (const wid of [inv.weekId, newWeekId].filter(Boolean) as string[]) {
        const recap = await this.prisma.weeklyRecap.findUnique({
          where: { storeId_weekId: { storeId: inv.storeId, weekId: wid } },
          include: { week: true },
        });
        if (recap?.status === 'LOCKED') {
          throw new BadRequestException(`${recap.week.label} is LOCKED. Reopen that week before changing its invoices.`);
        }
      }
    }

    await this.prisma.vendorInvoice.update({
      where: { id },
      data: { weekId: newWeekId, syncedToRecap: counts && !!newWeekId },
    });
    if (counts) {
      const vendor = inv.vendorId ? await this.prisma.vendor.findUnique({ where: { id: inv.vendorId } }) : null;
      const bucket = recapBucket(inv.vendorName, vendor?.type);
      const force = bucket === 'MCLANE' ? { mclane: true } : bucket === 'PRODUCE' ? { produce: true } : {};
      if (inv.weekId) await this.inventory.syncWeekInvoicesToRecap(inv.storeId, inv.weekId, user, force);
      if (newWeekId) await this.inventory.syncWeekInvoicesToRecap(inv.storeId, newWeekId, user, force);
    }
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'VENDOR_INVOICE',
      objectId: id,
      action: newWeekId ? 'MOVE_INVOICE_WEEK' : 'REMOVE_INVOICE_FROM_WEEK',
      oldValue: { weekId: inv.weekId, week: inv.week?.label },
      newValue: { weekId: newWeekId, week: newWeek?.label || null, reason: dto.reason?.trim() || null },
    });
    return this.get(user, id);
  }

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

  /**
   * Upload a vendor invoice. McLane PDFs and produce PDFs use the dedicated
   * parsers ported from the previous app (read with `pdftotext -layout`);
   * other PDFs and CSV exports use the generic reader. The invoice is held
   * as UPLOADED for review and only counts once posted.
   */
  async upload(
    user: any,
    file: UploadedFileLike,
    dto: { storeId: string; vendorName?: string; invoiceNo?: string; date?: string; termsDays?: string | number },
  ) {
    if (!dto.storeId) throw new BadRequestException('storeId is required.');
    this.auth.assertStoreAccess(user, dto.storeId);
    this.attachments.validateFile(file);
    const store = await this.prisma.store.findUnique({ where: { id: dto.storeId } });
    if (!store) throw new NotFoundException('Store not found.');

    const isPdf = (file.mimetype || '').includes('pdf') || /\.pdf$/i.test(file.originalname);
    const isCsv = /csv|excel/.test(file.mimetype || '') || /\.csv$/i.test(file.originalname);
    if (!isPdf && !isCsv) throw new BadRequestException('Upload a PDF or CSV invoice.');

    const chosenVendor = dto.vendorName?.trim()
      ? await this.prisma.vendor.findFirst({ where: { name: { equals: dto.vendorName.trim(), mode: 'insensitive' } } })
      : null;
    const chosenIsProduce =
      chosenVendor?.type === 'PRODUCE' || /produce/i.test(dto.vendorName || '');

    let inv: NormalizedInvoice;
    if (isPdf) {
      let layoutText: string | null = null;
      try {
        layoutText = await pdfToLayoutText(file.buffer);
      } catch (e: any) {
        this.logger.warn(`pdftotext unavailable or failed (${e?.message}); falling back to the generic PDF reader.`);
      }
      if (layoutText !== null && !layoutText.trim()) {
        throw new BadRequestException('The PDF has no readable text (it may be a scanned image). Enter the invoice manually.');
      }
      if (layoutText && looksLikeMcLane(layoutText)) {
        inv = await this.normalizeMcLane(layoutText, store, dto.storeId, chosenVendor?.name);
      } else if (layoutText && chosenIsProduce) {
        inv = this.normalizeProduce(layoutText, store, chosenVendor?.name || dto.vendorName!.trim());
      } else {
        let text = layoutText;
        if (text === null) {
          try {
            text = (await pdfParse(file.buffer)).text || '';
          } catch (e: any) {
            throw new BadRequestException(`Could not read the PDF: ${e?.message || 'unreadable file'}.`);
          }
          if (!text.trim()) {
            throw new BadRequestException('The PDF has no readable text (it may be a scanned image). Enter the invoice manually.');
          }
        }
        inv = this.normalizeGeneric(parseInvoiceText(text), 'PDF_UPLOAD');
        if (layoutText === null) {
          inv.warnings.push('pdftotext (Poppler) is not installed, so the basic PDF reader was used — check every field.');
        }
      }
    } else {
      inv = this.normalizeGeneric(parseInvoiceCsv(file.buffer.toString('utf8')), 'CSV_UPLOAD');
    }

    // Fields typed on the upload form win over what was read from the file.
    const vendorName = (dto.vendorName?.trim() ? chosenVendor?.name || dto.vendorName.trim() : inv.vendorName || '').trim();
    const invoiceNo = (dto.invoiceNo || inv.invoiceNo || '').trim().toUpperCase();
    const date = normalizeDate(dto.date || '') || inv.date;
    if (!vendorName) {
      throw new BadRequestException(
        'The vendor could not be detected — choose the vendor and upload again (produce invoices do not print the vendor name).',
      );
    }
    if (!invoiceNo) throw new BadRequestException('Invoice number could not be read — enter it and upload again.');
    if (!date) throw new BadRequestException('Invoice date could not be read — enter it and upload again.');

    const dup = await this.prisma.vendorInvoice.findFirst({
      where: { storeId: dto.storeId, invoiceNo, type: inv.type, vendorName: { equals: vendorName, mode: 'insensitive' } },
    });
    if (dup) {
      throw new BadRequestException(
        `${inv.type === 'CREDIT' ? 'Credit memo' : 'Invoice'} ${invoiceNo} from ${vendorName} was already recorded for this store (status ${dup.status}).`,
      );
    }

    const vendor = chosenVendor || (await this.prisma.vendor.findFirst({ where: { name: { equals: vendorName, mode: 'insensitive' } } }));
    const termsDays =
      dto.termsDays !== undefined && dto.termsDays !== ''
        ? Math.max(0, Number(dto.termsDays) || 0)
        : inv.termsDays ?? vendor?.termsDays ?? 14;

    // Match lines to the order guide by vendor item number.
    const itemNos = inv.lines.map((l) => l.vendorItemNo).filter(Boolean) as string[];
    const items = itemNos.length ? await this.prisma.item.findMany({ where: { vendorItemNo: { in: itemNos } } }) : [];
    const itemByNo = new Map(items.map((i) => [i.vendorItemNo, i]));
    const warnings = [...inv.warnings];
    let lineFood = 0;
    let unmatched = 0;
    const lineData = inv.lines.map((l) => {
      const item = l.vendorItemNo ? itemByNo.get(l.vendorItemNo) : undefined;
      if (!item) unmatched++;
      if (!item || item.category !== 'NON_FOOD') lineFood += l.extended;
      return {
        itemId: item?.id || null,
        lineNo: l.lineNo,
        vendorItemNo: l.vendorItemNo,
        description: l.description,
        qtyOrdered: l.qtyOrdered,
        qtyShipped: l.qtyShipped,
        unitOfMeasure: l.unitOfMeasure,
        unitPrice: l.unitPrice,
        extended: l.extended,
        exceptionCode: l.exceptionCode || null,
        glCode: l.glCode,
        // The parser's category (McLane GL) wins; otherwise the order guide's item category.
        category: l.category || (item ? (item.category === 'NON_FOOD' ? 'NON_FOOD' : 'FOOD') : null),
      };
    });
    if (unmatched && inv.foodAmount === null) {
      warnings.push(`${unmatched} line(s) did not match an item in the order guide; they are counted as food.`);
    }

    const total = round2(inv.total ?? 0);
    if (!(total > 0)) warnings.push('Total is $0.00 — enter the correct total before posting.');
    // McLane: food comes from the GL summary. Others: from the matched lines, or the whole total.
    let foodAmount =
      inv.foodAmount !== null
        ? round2(Math.min(Math.max(inv.foodAmount, 0), total))
        : inv.lines.length
          ? round2(Math.min(Math.abs(lineFood), total))
          : total;
    const miscAmount = round2(inv.miscAmount || 0);
    if (vendor && (vendor.type === 'SERVICE' || vendor.type === 'OTHER') && inv.foodAmount === null && unmatched === lineData.length) {
      // Sanitation, repairs, telecom and similar vendors are not food purchases.
      foodAmount = 0;
      warnings.push(`${vendor.name} is a ${vendor.type.toLowerCase()} vendor: this invoice is tracked in Accounts Payable but does not change the weekly recap.`);
    } else if (!recapBucket(vendorName, vendor?.type)) {
      warnings.push(`Invoices from ${vendorName} are tracked in Accounts Payable; only McLane and produce invoices change the weekly recap.`);
    }
    const nonFoodAmount = inv.nonFoodAmount !== null ? round2(inv.nonFoodAmount) : round2(total - foodAmount - miscAmount);

    if (inv.type === 'CREDIT' && inv.originalInvoiceNo) {
      const original = await this.prisma.vendorInvoice.findFirst({
        where: { storeId: dto.storeId, invoiceNo: inv.originalInvoiceNo, type: 'INVOICE' },
      });
      if (!original) {
        warnings.push(`The original invoice ${inv.originalInvoiceNo} this credit adjusts has not been recorded for this store.`);
      }
    }
    if (inv.type === 'CREDIT' && !inv.reasonCode) {
      warnings.push('Choose the credit reason (Damaged, Shortage, Mispick, ...) before posting.');
    }

    const invDate = new Date(date + 'T12:00:00.000Z');
    // The Denny's week is decided by delivery date when the invoice has one.
    const weekDay = inv.deliveryDate ? inv.deliveryDate.toISOString().slice(0, 10) : date;
    const week = await this.prisma.dennysWeek.findFirst({
      where: { startsAt: { lte: new Date(weekDay + 'T23:59:59.999Z') }, endsAt: { gte: new Date(weekDay + 'T00:00:00.000Z') } },
    });

    const created = await this.prisma.vendorInvoice.create({
      data: {
        storeId: dto.storeId,
        weekId: week?.id || null,
        vendorName,
        vendorId: vendor?.id || null,
        invoiceNo,
        poNumber: inv.poNumber,
        customerNumber: inv.customerNumber,
        date: invDate,
        deliveryDate: inv.deliveryDate,
        type: inv.type,
        reasonCode: inv.reasonCode,
        originalInvoiceNo: inv.originalInvoiceNo,
        total,
        foodAmount,
        nonFoodAmount,
        miscAmount,
        fileName: file.originalname,
        syncedToRecap: false,
        status: 'UPLOADED',
        source: inv.source,
        termsDays,
        dueDate: inv.dueDate || addDays(invDate, termsDays),
        parseWarnings: warnings,
        glSummary: inv.glSummary ?? undefined,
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
      newValue: { invoiceNo, vendorName, type: inv.type, total, foodAmount, parser: inv.parser, lines: lineData.length, warnings },
    });
    await this.notifications.notifyRoles(
      [Role.ACCOUNTANT],
      dto.storeId,
      {
        type: 'INVOICE_UPLOADED',
        title: `${inv.type === 'CREDIT' ? 'Credit memo' : 'Invoice'} ${invoiceNo} uploaded for review`,
        body: `${user.name} uploaded ${vendorName} ${inv.type === 'CREDIT' ? 'credit memo' : 'invoice'} ${invoiceNo} ($${total.toFixed(2)}) for #${created.store.storeNo}.${warnings.length ? ` ${warnings.length} item(s) need checking.` : ''}`,
        link: '/portal?tab=PAYABLES',
      },
      { excludeUserId: user.id },
    );
    return this.get(user, created.id);
  }

  /** McLane: totals and the food/non-food split come from the Customer Account Summary. */
  private async normalizeMcLane(text: string, store: any, storeId: string, vendorName?: string): Promise<NormalizedInvoice> {
    let p: ParsedMcLaneInvoice;
    try {
      p = parseMcLaneText(text);
    } catch (e: any) {
      throw new BadRequestException(`Could not read this McLane invoice: ${e?.message}`);
    }
    const warnings: string[] = [];
    if (p.storeUnitNumber && p.storeUnitNumber !== store.storeNo) {
      warnings.push(`This invoice is addressed to store #${p.storeUnitNumber}, not the selected store #${store.storeNo}.`);
    }
    if (p.customerNumber) {
      const accounts = await this.prisma.vendorAccount.findMany({
        where: { storeId, vendor: { name: { contains: 'mclane', mode: 'insensitive' } } },
      });
      const numeric = accounts.filter((a) => /^\d+$/.test(a.accountNo));
      if (numeric.length && !numeric.some((a) => a.accountNo === p.customerNumber)) {
        warnings.push(`Customer number ${p.customerNumber} does not match this store's McLane account (${numeric.map((a) => a.accountNo).join(', ')}).`);
      }
    }
    const glTotal = p.glSummary.reduce((s, r) => s + r.total, 0);
    if (Math.abs(glTotal - p.accountTotals.total) > 0.02) {
      warnings.push(`GL summary rows add up to $${glTotal.toFixed(2)} but Account Totals says $${p.accountTotals.total.toFixed(2)}.`);
    }
    const lineSum = p.lines.reduce((s, l) => s + l.extendedPrice, 0);
    const glAmount = p.glSummary.reduce((s, r) => s + r.amount, 0);
    if (Math.abs(lineSum - glAmount) > 0.02) {
      warnings.push(
        `Item lines add up to $${lineSum.toFixed(2)} but the GL summary's pre-tax amount is $${glAmount.toFixed(2)} — some line detail may be missing (the totals still come from the GL summary).`,
      );
    }
    for (const row of p.glSummary) {
      if (!row.name) warnings.push(`GL code ${row.code} has no label on the invoice ($${row.total.toFixed(2)}, counted as misc).`);
    }
    const groups = mclaneCostGroups(p.glSummary);
    for (const code of groups.unknownCodes) {
      if (p.glSummary.find((r) => r.code === code)?.name) {
        warnings.push(`GL code ${code} is not a known McLane code; counted as misc.`);
      }
    }
    const isCredit = p.docType === 'CREDIT_MEMO' || p.accountTotals.total < 0;
    // Credits are stored as positive amounts with type CREDIT, so flip the signs.
    const sign = isCredit ? -1 : 1;
    const unassigned = p.lines.filter((l) => !l.costGroup).length;
    if (unassigned) {
      warnings.push(`${unassigned} line(s) could not be matched to a McLane GL code; their category is taken from the order guide where possible.`);
    }
    const exception = p.lines.find((l) => l.exceptionCode)?.exceptionCode;
    return {
      parser: 'MCLANE',
      source: 'PDF_UPLOAD',
      vendorName: vendorName || 'McLane',
      invoiceNo: p.invoiceNumber,
      date: p.invoiceDate.toISOString().slice(0, 10),
      deliveryDate: p.deliveryDate,
      dueDate: p.dueDate,
      termsDays: p.termsDays,
      poNumber: p.poNumber,
      customerNumber: p.customerNumber,
      type: isCredit ? 'CREDIT' : 'INVOICE',
      reasonCode: isCredit ? (exception ? MCLANE_EXCEPTION_REASONS[exception] : null) : null,
      originalInvoiceNo: p.originalInvoiceNumber,
      total: Math.abs(p.accountTotals.total),
      foodAmount: round2(sign * groups.food),
      nonFoodAmount: round2(sign * groups.nonFood),
      miscAmount: round2(sign * groups.misc),
      glSummary: {
        rows: p.glSummary,
        accountTotals: p.accountTotals,
        food: groups.food,
        nonFood: groups.nonFood,
        misc: groups.misc,
        linesMatched: p.glMatch,
      },
      lines: p.lines.map((l) => {
        const shipped = l.qtyShipped ?? 0;
        return {
          lineNo: l.lineNo,
          vendorItemNo: l.itemNumber,
          description: l.description,
          qtyOrdered: l.qtyOrdered ?? 0,
          qtyShipped: shipped,
          unitOfMeasure: l.unitOfMeasure,
          unitPrice: l.unitPrice ?? (shipped ? round2(Math.abs(l.extendedPrice / shipped)) : 0),
          extended: l.extendedPrice,
          exceptionCode: l.exceptionCode,
          glCode: l.glCode,
          category: l.costGroup,
        };
      }),
      warnings,
    };
  }

  /** Produce: every line is food (produce GL); the vendor comes from the upload form. */
  private normalizeProduce(text: string, store: any, vendorName: string): NormalizedInvoice {
    let p: ParsedProduceInvoice;
    try {
      p = parseProduceText(text);
    } catch (e: any) {
      throw new BadRequestException(`Could not read this produce invoice: ${e?.message}`);
    }
    const warnings: string[] = [];
    if (p.storeUnitNumber && p.storeUnitNumber !== store.storeNo) {
      warnings.push(`This invoice is shipped to store #${p.storeUnitNumber}, not the selected store #${store.storeNo}.`);
    }
    const lineSum = round2(p.lines.reduce((s, l) => s + l.extendedPrice, 0));
    if (p.lines.length && Math.abs(lineSum - p.total) > 0.02) {
      warnings.push(`Item lines add up to $${lineSum.toFixed(2)} but the invoice total is $${p.total.toFixed(2)}.`);
    }
    if (!p.lines.length) warnings.push('No item lines were recognized; only the total was read.');
    return {
      parser: 'PRODUCE',
      source: 'PDF_UPLOAD',
      vendorName,
      invoiceNo: p.invoiceNumber,
      date: p.deliveryDate ? p.deliveryDate.toISOString().slice(0, 10) : null,
      deliveryDate: p.deliveryDate,
      dueDate: null,
      termsDays: null,
      poNumber: p.poNumber,
      customerNumber: p.customerNumber,
      type: 'INVOICE',
      reasonCode: null,
      originalInvoiceNo: null,
      total: p.total,
      foodAmount: p.total,
      nonFoodAmount: 0,
      miscAmount: 0,
      glSummary: null,
      // As in the previous app, produce invoices post entirely to produce (food).
      lines: p.lines.map((l) => ({
        lineNo: l.lineNo,
        vendorItemNo: l.itemNumber,
        description: l.description,
        qtyOrdered: l.qty,
        qtyShipped: l.qty,
        unitOfMeasure: l.unitOfMeasure,
        unitPrice: l.unitPrice,
        extended: l.extendedPrice,
        exceptionCode: null,
        glCode: '5072',
        category: 'FOOD',
      })),
      warnings,
    };
  }

  private normalizeGeneric(p: ParsedInvoice, source: 'PDF_UPLOAD' | 'CSV_UPLOAD'): NormalizedInvoice {
    return {
      parser: source === 'CSV_UPLOAD' ? 'CSV' : 'GENERIC_PDF',
      source,
      vendorName: p.vendorName,
      invoiceNo: p.invoiceNo,
      date: p.date,
      deliveryDate: null,
      dueDate: null,
      termsDays: null,
      poNumber: p.poNumber,
      customerNumber: null,
      type: p.isCredit ? 'CREDIT' : 'INVOICE',
      reasonCode: null,
      originalInvoiceNo: null,
      total: p.total,
      foodAmount: null,
      nonFoodAmount: null,
      miscAmount: 0,
      glSummary: null,
      lines: p.lines.map((l, i) => ({
        ...l,
        lineNo: i + 1,
        unitOfMeasure: null,
        exceptionCode: null,
        glCode: null,
        category: null,
      })),
      warnings: [...p.warnings],
    };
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
    data.nonFoodAmount = round2(total - food - (inv.miscAmount || 0));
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
