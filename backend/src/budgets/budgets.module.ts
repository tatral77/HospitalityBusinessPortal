import { Body, Controller, Delete, Get, Module, Param, Post, Put, Query, Request, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from '../rbac/permissions.guard';
import { MasterModule } from '../master/master.module';
import { RecapModule } from '../recap/recap.module';
import { BudgetsService } from './budgets.service';
import { ForecastsService } from './forecasts.service';

const FORECAST_FILE = { limits: { fileSize: 1024 * 1024 } };

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('budgets')
export class BudgetsController {
  constructor(
    private readonly budgets: BudgetsService,
    private readonly forecasts: ForecastsService,
  ) {}

  /** ?storeIds=a,b&fromWeekId=..&toWeekId=.. -> one row per store x week. */
  @Get('grid')
  @RequirePermission('budget.manage')
  grid(@Request() req: any, @Query('storeIds') storeIds: string, @Query('fromWeekId') fromWeekId: string, @Query('toWeekId') toWeekId: string) {
    return this.budgets.grid(req.user, {
      storeIds: (storeIds || '').split(',').map((s) => s.trim()).filter(Boolean),
      fromWeekId,
      toWeekId,
    });
  }

  @Put()
  @RequirePermission('budget.manage')
  save(@Request() req: any, @Body() body: { rows: any[] }) {
    return this.budgets.save(req.user, body?.rows || []);
  }

  @Delete('store/:storeId/week/:weekId')
  @RequirePermission('budget.manage')
  remove(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string) {
    return this.budgets.remove(req.user, storeId, weekId);
  }

  /** Multipart "file" (CSV) and optional "storeId". Reads and checks the file; nothing is saved. */
  @Post('forecasts/preview')
  @RequirePermission('budget.manage')
  @UseInterceptors(FileInterceptor('file', FORECAST_FILE))
  previewForecast(@Request() req: any, @UploadedFile() file: Express.Multer.File, @Body() body: { storeId?: string }) {
    return this.forecasts.preview(req.user, file, body?.storeId);
  }

  /** The same file again with "storeId", and optionally "replaceWeekIds" (comma separated) and "scenario". */
  @Post('forecasts')
  @RequirePermission('budget.manage')
  @UseInterceptors(FileInterceptor('file', FORECAST_FILE))
  saveForecast(
    @Request() req: any,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { storeId: string; replaceWeekIds?: string; scenario?: string },
  ) {
    return this.forecasts.save(req.user, file, {
      storeId: body?.storeId,
      replaceWeekIds: (body?.replaceWeekIds || '').split(',').map((s) => s.trim()).filter(Boolean),
      scenario: body?.scenario,
    });
  }

  @Get('forecasts')
  @RequirePermission('budget.manage')
  forecastUploads(@Request() req: any) {
    return this.forecasts.uploads(req.user);
  }

  /** Budget, labor status and actuals for one store's week (any user with access to the store). */
  @Get('store/:storeId/week/:weekId')
  forWeek(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string) {
    return this.budgets.forWeek(req.user, storeId, weekId);
  }

  @Post('store/:storeId/week/:weekId/request-approval')
  @RequirePermission('schedule.edit', 'schedule.publish')
  requestApproval(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string, @Body() body: { reason: string }) {
    return this.budgets.requestApproval(req.user, storeId, weekId, body?.reason);
  }

  @Post('approvals/:id/decide')
  @RequirePermission('budget.approve')
  decide(@Request() req: any, @Param('id') id: string, @Body() body: { decision: 'APPROVED' | 'REJECTED'; comment?: string }) {
    return this.budgets.decide(req.user, id, body);
  }
}

@Module({
  imports: [AuthModule, MasterModule, RecapModule],
  controllers: [BudgetsController],
  providers: [BudgetsService, ForecastsService],
  exports: [BudgetsService],
})
export class BudgetsModule {}
