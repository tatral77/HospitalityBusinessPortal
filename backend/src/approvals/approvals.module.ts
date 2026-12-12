import { Controller, Get, Module, Query, Request, UseGuards } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BudgetsModule } from '../budgets/budgets.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApprovalsService } from './approvals.service';

@UseGuards(JwtAuthGuard)
@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  @Get('queue')
  queue(@Request() req: any, @Query('storeId') storeId?: string) {
    return this.approvals.queue(req.user, storeId);
  }

  @Get('history')
  history(@Request() req: any, @Query('limit') limit?: string) {
    return this.approvals.history(req.user, limit ? Number(limit) : 50);
  }
}

@Module({
  imports: [AuthModule, BudgetsModule],
  controllers: [ApprovalsController],
  providers: [ApprovalsService],
})
export class ApprovalsModule {}
