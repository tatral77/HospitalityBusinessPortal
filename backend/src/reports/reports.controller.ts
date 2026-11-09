import { BadRequestException, Controller, Get, Param, Query, Request, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from '../rbac/permissions.guard';
import { RbacService } from '../rbac/rbac.service';
import { ReportsService } from './reports.service';
import { toCsv, toXlsx } from './export.util';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly rbac: RbacService,
  ) {}

  @Get()
  @RequirePermission('report.view')
  catalog() {
    return this.reports.catalog();
  }

  /** ?format=json (default), csv or xlsx. Exports need the report.export permission. */
  @Get(':key')
  @RequirePermission('report.view')
  async run(@Request() req: any, @Param('key') key: string, @Query() q: any, @Res() res: Response) {
    const format = (q.format || 'json').toLowerCase();
    if (!['json', 'csv', 'xlsx'].includes(format)) throw new BadRequestException('format must be json, csv or xlsx.');
    if (format !== 'json') {
      await this.rbac.assertPermission(req.user, 'report.export');
    }
    const report = await this.reports.run(req.user, key, q);
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `${report.key}-${stamp}`;
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
      return res.send(toCsv(report));
    }
    if (format === 'xlsx') {
      const buf = toXlsx(report);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
      res.setHeader('Content-Length', buf.length);
      return res.end(buf);
    }
    return res.json(report);
  }
}
