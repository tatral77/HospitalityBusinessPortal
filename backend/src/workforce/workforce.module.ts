import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PayrollModule } from '../payroll/payroll.module';
import { BudgetsModule } from '../budgets/budgets.module';
import { EmployeesService } from './employees.service';
import { SchedulingService } from './scheduling.service';
import { WorkforceController } from './workforce.controller';

@Module({
  imports: [AuthModule, PayrollModule, BudgetsModule],
  controllers: [WorkforceController],
  providers: [EmployeesService, SchedulingService],
  exports: [EmployeesService, SchedulingService],
})
export class WorkforceModule {}
