import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { calendarWeekStarting, dennysYearStart } from '../master/dennys-calendar';
import { MasterService } from '../master/master.service';
import { PrismaService } from '../prisma/prisma.service';
import { BudgetsService } from './budgets.service';
import { ForecastLine, parseForecastCsv, Scenario, SCENARIOS } from './forecast-parser';

const DAY_MS = 24 * 60 * 60 * 1000;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Sales forecast files: check one, save it, and feed it to the budget screen. */
@Injectable()
export class ForecastsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly master: MasterService,
    private readonly budgets: BudgetsService,
  ) {}

  /** Everything the preview screen shows. Saves nothing. */
  async preview(user: any, file: Express.Multer.File | undefined, chosenStoreId?: string) {
    const parsed = this.read(file);
    const visible = this.auth.getVisibleStoreIds(user);
    const stores = await this.prisma.store.findMany({
      where: visible === 'ALL' ? {} : { id: { in: visible } },
      select: { id: true, storeNo: true, city: true },
      orderBy: { storeNo: 'asc' },
    });
    // The file has no store column; its name does ("8594-2027.csv").
    const numbers = file!.originalname.split(/\D+/);
    const named = stores.filter((s) => numbers.includes(s.storeNo));
    const detected = named.length === 1 ? named[0] : null;
    const store = chosenStoreId ? stores.find((s) => s.id === chosenStoreId) : detected;
    if (chosenStoreId && !store) throw new BadRequestException('Choose a valid store.');

    const weeks = await this.matchWeeks(parsed.lines);
    const weekIds = Array.from(weeks.values()).map((w) => w.id);
    const where = { storeId: store?.id ?? '', weekId: { in: weekIds } };
    const [budgets, locked, current] = store
      ? await Promise.all([
          this.prisma.weeklyBudget.findMany({ where }),
          this.prisma.weeklyRecap.findMany({ where: { ...where, status: 'LOCKED' }, select: { weekId: true } }),
          this.prisma.salesForecast.findMany({ where: { ...where, active: true } }),
        ])
      : [[], [], []];

    const rows = parsed.lines.map((l) => {
      const week = l.startDate ? weeks.get(l.startDate) : undefined;
      const b = week && budgets.find((x) => x.weekId === week.id);
      return {
        ...l,
        error: l.error ?? (week ? null : "No Denny's week starts on this date (weeks start on Thursday)."),
        weekId: week?.id ?? null,
        weekLabel: week?.label ?? null,
        changePct: l.priorBase && l.selected ? round2((l.selected / l.priorBase - 1) * 100) : null,
        currentSelected: (week && current.find((x) => x.weekId === week.id)?.selected) ?? null,
        budget: b ? { projectedSales: b.projectedSales, laborPct: b.laborPct, foodPct: b.foodPct } : null,
        locked: !!week && locked.some((x) => x.weekId === week.id),
      };
    });

    const warnings: string[] = [];
    if (store && detected && store.id !== detected.id) {
      warnings.push(`The file name says store #${detected.storeNo}, but you chose #${store.storeNo}.`);
    }
    const good = rows.filter((r) => !r.error);
    const dates = good.map((r) => Date.parse(r.startDate!)).sort((a, b) => a - b);
    const gaps = dates.slice(1).reduce((n, d, i) => n + Math.round((d - dates[i]) / (7 * DAY_MS)) - 1, 0);
    if (gaps) warnings.push(`${gaps} week(s) are missing between the first and last week in the file.`);
    const odd = good.filter((r) => !(r.conservative! <= r.base! && r.base! <= r.optimistic!));
    if (odd.length) {
      warnings.push(`Conservative, Base and Optimistic are out of order on line(s) ${odd.map((r) => r.line).join(', ')}.`);
    }
    const replaced = good.filter((r) => r.currentSelected !== null).length;
    if (replaced) warnings.push(`${replaced} week(s) already have a forecast. Saving replaces it and keeps the old one as history.`);

    const sum = (k: 'priorBase' | Scenario) => round2(good.reduce((t, r) => t + (r[k] || 0), 0));
    return {
      fileName: file!.originalname,
      store: store ?? null,
      storeFromFileName: !!detected && store?.id === detected.id,
      forecastYear: parsed.forecastYear,
      priorYear: parsed.priorYear,
      rows,
      errorCount: rows.length - good.length,
      skipped: parsed.skipped,
      warnings,
      totals: {
        priorBase: sum('priorBase'),
        conservative: sum('conservative'),
        base: sum('base'),
        optimistic: sum('optimistic'),
        selected: sum('selected'),
      },
    };
  }

  /**
   * Save a file for one store. The file is read and checked again here, so what is
   * saved never depends on numbers sent back by the browser. Budgets change only for
   * the weeks listed in replaceWeekIds, keeping each week's labor and food %.
   */
  async save(
    user: any,
    file: Express.Multer.File | undefined,
    opts: { storeId: string; replaceWeekIds: string[]; scenario?: string },
  ) {
    if (!opts.storeId) throw new BadRequestException('Choose the store this forecast is for.');
    const scenario = (opts.scenario || 'selected') as Scenario;
    if (!SCENARIOS.includes(scenario)) throw new BadRequestException('Choose a valid scenario.');
    const p = await this.preview(user, file, opts.storeId);
    if (p.errorCount) {
      throw new BadRequestException(`${p.errorCount} row(s) have problems. Fix the file and upload it again; nothing was saved.`);
    }
    const replace = Array.from(new Set(opts.replaceWeekIds)).map((weekId) => {
      const row = p.rows.find((r) => r.weekId === weekId);
      if (!row?.budget) throw new BadRequestException('A week chosen for replacement has no budget in this file. Preview the file again.');
      if (row.locked) throw new BadRequestException(`${row.weekLabel!.slice(0, 3)} is locked, so its budget cannot be replaced.`);
      return { storeId: opts.storeId, weekId, ...row.budget, projectedSales: row[scenario]! };
    });

    const upload = await this.prisma.$transaction(async (tx) => {
      // One upload per store at a time, so two can't both become the current forecast.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'sales-forecast:' + opts.storeId}))`;
      await tx.salesForecast.updateMany({
        where: { storeId: opts.storeId, weekId: { in: p.rows.map((r) => r.weekId!) }, active: true },
        data: { active: false },
      });
      return tx.salesForecastUpload.create({
        data: {
          storeId: opts.storeId,
          fileName: p.fileName,
          forecastYear: p.forecastYear,
          uploadedById: user.id,
          uploadedByName: user.name,
          rows: {
            createMany: {
              data: p.rows.map((r) => ({
                storeId: opts.storeId,
                weekId: r.weekId!,
                priorBase: r.priorBase,
                conservative: r.conservative!,
                base: r.base!,
                optimistic: r.optimistic!,
                selected: r.selected!,
              })),
            },
          },
        },
      });
    });
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'SALES_FORECAST',
      objectId: upload.id,
      action: 'UPLOAD_SALES_FORECAST',
      newValue: { storeNo: p.store!.storeNo, fileName: p.fileName, weeks: p.rows.length, totals: p.totals },
    });
    if (replace.length) await this.budgets.save(user, await this.withNotes(opts.storeId, replace));

    const sorted = [...p.rows].sort((a, b) => a.startDate!.localeCompare(b.startDate!));
    return {
      uploadId: upload.id,
      storeId: opts.storeId,
      weeks: p.rows.length,
      budgetsReplaced: replace.length,
      fromWeekId: sorted[0].weekId,
      toWeekId: sorted[sorted.length - 1].weekId,
    };
  }

  /** Past uploads, newest first, with how many of their weeks are still in use. */
  async uploads(user: any) {
    const visible = this.auth.getVisibleStoreIds(user);
    const list = await this.prisma.salesForecastUpload.findMany({
      where: visible === 'ALL' ? {} : { storeId: { in: visible } },
      include: {
        store: { select: { storeNo: true, city: true } },
        rows: { select: { active: true, selected: true, week: { select: { startsAt: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return list.map(({ rows, store, ...u }) => {
      const dates = rows.map((r) => r.week.startsAt.getTime());
      return {
        ...u,
        storeName: `#${store.storeNo} ${store.city}`,
        weeks: rows.length,
        activeWeeks: rows.filter((r) => r.active).length,
        firstWeek: new Date(Math.min(...dates)),
        lastWeek: new Date(Math.max(...dates)),
        selectedTotal: round2(rows.reduce((t, r) => t + r.selected, 0)),
      };
    });
  }

  private read(file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Choose a CSV file to upload.');
    if (!/\.csv$/i.test(file.originalname)) {
      throw new BadRequestException('Upload a .csv file. In Excel, use Save As and choose CSV (Comma delimited).');
    }
    try {
      return parseForecastCsv(file.buffer.toString('utf8'));
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }
  }

  /** Calendar weeks by start date (yyyy-mm-dd), creating a year's calendar if it was never opened. */
  private async matchWeeks(lines: ForecastLine[]) {
    const thisYear = new Date().getUTCFullYear();
    const years = new Set<number>();
    for (const { startDate } of lines) {
      const y = startDate ? Number(startDate.slice(0, 4)) : 0;
      if (Math.abs(y - thisYear) > 5) continue; // a typo, not a year worth creating
      const week = calendarWeekStarting(new Date(`${startDate}T${dennysYearStart(y).toISOString().slice(11)}`));
      if (week) years.add(week.year);
    }
    const weeks = new Map<string, { id: string; label: string }>();
    for (const y of years) {
      for (const w of await this.master.listWeeks(y)) weeks.set(w.startsAt.toISOString().slice(0, 10), w);
    }
    return new Map(lines.filter((l) => l.startDate && weeks.has(l.startDate)).map((l) => [l.startDate!, weeks.get(l.startDate!)!]));
  }

  /** Saving a budget overwrites its note, so carry the existing notes over. */
  private async withNotes<T extends { weekId: string }>(storeId: string, rows: T[]) {
    const saved = await this.prisma.weeklyBudget.findMany({
      where: { storeId, weekId: { in: rows.map((r) => r.weekId) } },
      select: { weekId: true, notes: true },
    });
    return rows.map((r) => ({ ...r, notes: saved.find((s) => s.weekId === r.weekId)?.notes ?? undefined }));
  }
}
