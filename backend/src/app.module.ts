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
import { RbacModule } from './rbac/rbac.module';
import { NotificationsModule } from './notifications/notifications.module';
import { FilesModule } from './files/files.module';
import { MasterDataModule } from './master-data/master-data.module';
import { InvoicesModule } from './invoices/invoices.module';
import { ReportsModule } from './reports/reports.module';
import { WorkforceModule } from './workforce/workforce.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { HealthModule } from './health/health.controller';
import { ReceiptsModule } from './receipts/receipts.module';
import { BudgetsModule } from './budgets/budgets.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditModule,
    RbacModule,
    NotificationsModule,
    FilesModule,
    MasterDataModule,
    HealthModule,
    AuthModule,
    InvoicesModule,
    ReportsModule,
    WorkforceModule,
    ApprovalsModule,
    ReceiptsModule,
    BudgetsModule,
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
