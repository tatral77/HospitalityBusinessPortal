import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Request,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AttachmentsService, MAX_UPLOAD_BYTES } from './attachments.service';

@UseGuards(JwtAuthGuard)
@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Get()
  list(@Request() req: any, @Query('objectType') objectType: string, @Query('objectId') objectId: string) {
    return this.attachments.list(req.user, objectType, objectId);
  }

  @Post(':objectType/:objectId')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  upload(
    @Request() req: any,
    @Param('objectType') objectType: string,
    @Param('objectId') objectId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.attachments.upload(req.user, objectType.toUpperCase(), objectId, file);
  }

  @Get(':id/download')
  async download(@Request() req: any, @Param('id') id: string, @Res() res: Response) {
    const { attachment, buffer } = await this.attachments.getForDownload(req.user, id);
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${attachment.fileName.replace(/["\r\n]/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(buffer);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id') id: string) {
    return this.attachments.remove(req.user, id);
  }
}
