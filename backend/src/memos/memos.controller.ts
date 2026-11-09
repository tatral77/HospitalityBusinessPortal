import { Body, Controller, Get, Param, Post, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MemosService } from './memos.service';

@UseGuards(JwtAuthGuard)
@Controller('memos')
export class MemosController {
  constructor(private readonly memosService: MemosService) {}

  @Get()
  async list(@Request() req: any) {
    return this.memosService.listMemos(req.user);
  }

  @Post()
  async create(
    @Request() req: any,
    @Body()
    body: {
      title: string;
      body: string;
      priority?: string;
      targetAllStores: boolean;
      storeIds?: string[];
      signedByName?: string;
      signedByTitle?: string;
    },
  ) {
    return this.memosService.createMemo(req.user, body);
  }

  @Post(':id/acknowledge')
  async acknowledge(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { storeId?: string; ackNote?: string },
  ) {
    return this.memosService.acknowledgeMemo(req.user, id, body);
  }
}

