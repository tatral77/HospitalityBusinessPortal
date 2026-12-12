import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ApprovalRulesService } from './approval-rules.service';
import { MasterDataController } from './master-data.controller';
import { MasterDataService } from './master-data.service';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [MasterDataController],
  providers: [MasterDataService, ApprovalRulesService],
  exports: [MasterDataService, ApprovalRulesService],
})
export class MasterDataModule {}
