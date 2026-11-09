import { Body, Controller, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PayrollService } from './payroll.service';

@UseGuards(JwtAuthGuard)
@Controller('payroll')
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get('employees')
  async listEmployees(@Request() req: any, @Query('storeId') storeId?: string) {
    return this.payrollService.listEmployees(req.user, storeId);
  }

  @Patch('employees/:id/mapping')
  async updateMapping(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.payrollService.updateEmployeeMapping(req.user, id, body);
  }

  @Get('store/:storeId/periods')
  async listPeriods(@Request() req: any, @Param('storeId') storeId: string) {
    return this.payrollService.listPayPeriods(req.user, storeId);
  }

  @Post('periods/:id/import-xformity')
  async importXformity(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { rows: any[] },
  ) {
    return this.payrollService.importXformityPayroll(req.user, id, body.rows || []);
  }

  @Post('periods/:id/export-epi')
  async exportEpi(@Request() req: any, @Param('id') id: string) {
    return this.payrollService.generateEpiExport(req.user, id);
  }

  @Post('batch-export-all')
  async batchExportAll(@Request() req: any, @Body() body: { adpWeekNo?: number }) {
    return this.payrollService.runAllStoresPayrollBatch(req.user, body.adpWeekNo || 45);
  }

  @Get('store/:storeId/advances')
  async listAdvances(@Request() req: any, @Param('storeId') storeId: string) {
    return this.payrollService.listAdvances(req.user, storeId);
  }

  @Post('advances')
  async createAdvance(@Request() req: any, @Body() body: any) {
    return this.payrollService.createAdvance(req.user, body);
  }

  @Patch('onboarding-tasks/:id')
  async toggleOnboardingTask(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { completed: boolean },
  ) {
    return this.payrollService.toggleOnboardingTask(req.user, id, body.completed);
  }

  @Get('store/:storeId/applicants')
  async listApplicants(@Request() req: any, @Param('storeId') storeId: string) {
    return this.payrollService.listApplicants(req.user, storeId);
  }

  @Post('applicants/:id/accept')
  async acceptApplicant(@Request() req: any, @Param('id') id: string) {
    return this.payrollService.acceptApplicantOffer(req.user, id);
  }

  @Get('store/:storeId/week/:weekId/schedule')
  async listSchedule(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
  ) {
    return this.payrollService.listScheduleShifts(req.user, storeId, weekId);
  }

  @Post('schedule')
  async createScheduleShift(@Request() req: any, @Body() body: any) {
    return this.payrollService.createScheduleShift(req.user, body);
  }
}

