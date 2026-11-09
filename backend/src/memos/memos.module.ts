import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MemosController } from './memos.controller';
import { MemosService } from './memos.service';

@Module({
  imports: [AuthModule],
  controllers: [MemosController],
  providers: [MemosService],
})
export class MemosModule {}

