import { Body, Controller, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MasterService } from './master.service';
import { AuditService } from '../audit/audit.service';

@Controller('master')
export class MasterController {
  constructor(
    private readonly masterService: MasterService,
    private readonly auditService: AuditService,
  ) {}

  // FR-1.20: Public store directory for LoneStarHospitality.com home page
  @Get('public/stores')
  async listPublicStores() {
    return this.masterService.listPublicStores();
  }

  @UseGuards(JwtAuthGuard)
  @Get('entities')
  async listEntities(@Request() req: any) {
    return this.masterService.listEntities(req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Post('entities')
  async saveEntity(@Request() req: any, @Body() body: any) {
    return this.masterService.createOrUpdateEntity(req.user, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('stores')
  async listStores(@Request() req: any) {
    return this.masterService.listStores(req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Post('stores')
  async saveStore(@Request() req: any, @Body() body: any) {
    return this.masterService.createOrUpdateStore(req.user, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('weeks')
  async listWeeks(@Query('year') year?: string) {
    return this.masterService.listWeeks(year ? Number(year) : 2026);
  }

  @UseGuards(JwtAuthGuard)
  @Post('weeks/generate/:year')
  async generateCalendar(@Param('year') year: string, @Request() req: any) {
    return this.masterService.generateCalendarForYear(Number(year), req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Get('natures')
  async listNatures() {
    return this.masterService.listNatures();
  }

  @UseGuards(JwtAuthGuard)
  @Get('audit-logs')
  async listAuditLogs(
    @Query('objectType') objectType?: string,
    @Query('objectId') objectId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auditService.findAll({
      objectType,
      objectId,
      limit: limit ? Number(limit) : 100,
    });
  }
}

