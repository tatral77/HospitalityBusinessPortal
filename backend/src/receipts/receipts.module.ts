import { Controller, Module, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from '../rbac/permissions.guard';
import { MAX_UPLOAD_BYTES } from '../files/attachments.service';
import { ReceiptsService } from './receipts.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('receipts')
export class ReceiptsController {
  constructor(private readonly receipts: ReceiptsService) {}

  /** Multipart field "file": a PDF receipt or a photo. Returns the fields read from it; nothing is saved. */
  @Post('scan')
  @RequirePermission('paidout.create', 'expense.create')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  scan(@UploadedFile() file: Express.Multer.File) {
    return this.receipts.scan(file);
  }
}

@Module({
  controllers: [ReceiptsController],
  providers: [ReceiptsService],
})
export class ReceiptsModule {}
