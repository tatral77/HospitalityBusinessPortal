import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from '../rbac/permissions.guard';
import { MAX_UPLOAD_BYTES } from '../files/attachments.service';
import { InvoicesService } from './invoices.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  @RequirePermission('invoice.view')
  list(@Request() req: any, @Query() q: any) {
    return this.invoices.list(req.user, q);
  }

  @Get('ap-aging')
  @RequirePermission('invoice.view')
  apAging(@Request() req: any, @Query('storeId') storeId?: string, @Query('asOf') asOf?: string) {
    return this.invoices.apAging(req.user, { storeId, asOf });
  }

  @Post('upload')
  @RequirePermission('invoice.upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  upload(@Request() req: any, @UploadedFile() file: Express.Multer.File, @Body() body: any) {
    return this.invoices.upload(req.user, file, body);
  }

  @Get('week/:storeId/:weekId')
  @RequirePermission('invoice.view')
  forWeek(@Request() req: any, @Param('storeId') storeId: string, @Param('weekId') weekId: string) {
    return this.invoices.listForWeek(req.user, storeId, weekId);
  }

  /** { weekId } moves the invoice to that week; { weekId: null, reason } removes it from its week. */
  @Post(':id/week')
  @RequirePermission('invoice.review', 'invoice.post')
  assignWeek(@Request() req: any, @Param('id') id: string, @Body() body: { weekId: string | null; reason?: string }) {
    return this.invoices.assignWeek(req.user, id, body);
  }

  @Get(':id')
  @RequirePermission('invoice.view')
  get(@Request() req: any, @Param('id') id: string) {
    return this.invoices.get(req.user, id);
  }

  @Patch(':id')
  @RequirePermission('invoice.review')
  update(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.invoices.update(req.user, id, body);
  }

  @Post(':id/review')
  @RequirePermission('invoice.review')
  review(@Request() req: any, @Param('id') id: string) {
    return this.invoices.markReviewed(req.user, id);
  }

  @Post(':id/post')
  @RequirePermission('invoice.post')
  post(@Request() req: any, @Param('id') id: string) {
    return this.invoices.post(req.user, id);
  }

  @Post(':id/pay')
  @RequirePermission('invoice.pay')
  pay(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.invoices.pay(req.user, id, body);
  }

  @Post(':id/void')
  @RequirePermission('invoice.void')
  void(@Request() req: any, @Param('id') id: string, @Body() body: { reason: string }) {
    return this.invoices.void(req.user, id, body);
  }
}
