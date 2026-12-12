import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from '../rbac/permissions.guard';
import { EmployeesService } from './employees.service';
import { SchedulingService } from './scheduling.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('workforce')
export class WorkforceController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly scheduling: SchedulingService,
  ) {}

  // Employees ------------------------------------------------------------------
  @Get('employees')
  @RequirePermission('employee.view')
  list(@Request() req: any, @Query() q: any) {
    return this.employees.list(req.user, q);
  }

  @Post('employees')
  @RequirePermission('employee.manage')
  create(@Request() req: any, @Body() body: any) {
    return this.employees.create(req.user, body);
  }

  @Get('employees/:id')
  @RequirePermission('employee.view')
  get(@Request() req: any, @Param('id') id: string) {
    return this.employees.get(req.user, id);
  }

  @Patch('employees/:id')
  @RequirePermission('employee.manage')
  update(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.employees.update(req.user, id, body);
  }

  @Post('employees/:id/status')
  @RequirePermission('employee.manage')
  changeStatus(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.employees.changeStatus(req.user, id, body);
  }

  @Put('employees/:id/jobs')
  @RequirePermission('employee.rates')
  setJobRate(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.employees.setJobRate(req.user, id, body);
  }

  @Delete('employees/:id/jobs/:jobCode')
  @RequirePermission('employee.rates')
  removeJob(@Request() req: any, @Param('id') id: string, @Param('jobCode') jobCode: string) {
    return this.employees.removeJob(req.user, id, jobCode);
  }

  @Post('employees/:id/salary')
  @RequirePermission('employee.rates')
  setSalary(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.employees.setWeeklySalary(req.user, id, body);
  }

  // Scheduling -----------------------------------------------------------------
  @Get('schedule/:storeId/:weekId')
  @RequirePermission('employee.view', 'schedule.edit')
  getWeek(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string) {
    return this.scheduling.getWeek(req.user, storeId, weekId);
  }

  @Post('schedule/:storeId/:weekId/shifts')
  @RequirePermission('schedule.edit')
  addShift(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string, @Body() body: any) {
    return this.scheduling.addShift(req.user, storeId, weekId, body);
  }

  @Patch('shifts/:id')
  @RequirePermission('schedule.edit')
  updateShift(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.scheduling.updateShift(req.user, id, body);
  }

  @Delete('shifts/:id')
  @RequirePermission('schedule.edit')
  deleteShift(@Request() req: any, @Param('id') id: string) {
    return this.scheduling.deleteShift(req.user, id);
  }

  @Post('schedule/:storeId/:weekId/publish')
  @RequirePermission('schedule.publish')
  publish(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string, @Body() body: { notes?: string }) {
    return this.scheduling.publish(req.user, storeId, weekId, body?.notes);
  }

  @Post('schedule/:storeId/:weekId/unpublish')
  @RequirePermission('schedule.publish')
  unpublish(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string, @Body() body: { reason: string }) {
    return this.scheduling.unpublish(req.user, storeId, weekId, body?.reason);
  }

  @Post('schedule/:storeId/:weekId/copy-previous')
  @RequirePermission('schedule.edit')
  copyPrevious(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string) {
    return this.scheduling.copyPreviousWeek(req.user, storeId, weekId);
  }

  @Post('schedule/:storeId/:weekId/import')
  @RequirePermission('schedule.edit')
  importCsv(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string, @Body() body: { csv: string }) {
    return this.scheduling.importCsv(req.user, storeId, weekId, body?.csv);
  }
}
