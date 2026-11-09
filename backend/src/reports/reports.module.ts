import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RecapModule } from '../recap/recap.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [AuthModule, RecapModule, InvoicesModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
