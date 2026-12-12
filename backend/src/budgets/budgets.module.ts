import { Body, Controller, Delete, Get, Module, Param, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from '../rbac/permissions.guard';
import { RecapModule } from '../recap/recap.module';
import { BudgetsService } from './budgets.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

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
  imports: [AuthModule, RecapModule],
  controllers: [BudgetsController],
  providers: [BudgetsService],
  exports: [BudgetsService],
})
export class BudgetsModule {}
