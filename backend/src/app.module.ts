import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { MasterModule } from './master/master.module';
import { RecapModule } from './recap/recap.module';
import { ExpensesModule } from './expenses/expenses.module';
import { MemosModule } from './memos/memos.module';
import { InventoryModule } from './inventory/inventory.module';
import { PayrollModule } from './payroll/payroll.module';
import { FinancialsModule } from './financials/financials.module';
import { PerformanceModule } from './performance/performance.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditModule,
    AuthModule,
    MasterModule,
    RecapModule,
    ExpensesModule,
    MemosModule,
    InventoryModule,
    PayrollModule,
    FinancialsModule,
    PerformanceModule,
  ],
})
export class AppModule {}
