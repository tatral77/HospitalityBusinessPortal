import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RecapService } from './recap.service';

@UseGuards(JwtAuthGuard)
@Controller('recaps')
export class RecapController {
  constructor(private readonly recapService: RecapService) {}

  @Get('dashboard')
  async getPortfolioDashboard(@Request() req: any, @Query('weekId') weekId: string) {
    return this.recapService.getPortfolioDashboard(req.user, weekId);
  }

  @Get('store/:storeId/summary')
  async getStoreSummary(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Query('year') year?: string,
  ) {
    return this.recapService.getStoreYearlySummary(req.user, storeId, year ? Number(year) : 2026);
  }

  @Get('store/:storeId/monthly')
  async getMonthlyView(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Query('year') year: string,
    @Query('month') month: string,
    @Query('entryType') entryType?: string,
  ) {
    return this.recapService.getMonthlyView(
      req.user,
      storeId,
      Number(year || 2026),
      Number(month || 1),
      entryType,
    );
  }

  @Get('store/:storeId/week/:weekId')
  async getRecap(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
  ) {
    return this.recapService.getOrCreateRecap(req.user, storeId, weekId);
  }

  @Patch('store/:storeId/week/:weekId/inputs')
  async updateInputs(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
    @Body()
    body: {
      netSale?: number;
      laborSystem?: number;
      mclaneTotal?: number;
      mclaneFood?: number;
      produce?: number;
      notes?: string;
    },
  ) {
    return this.recapService.updateRecapInputs(req.user, storeId, weekId, body);
  }

  @Post('store/:storeId/week/:weekId/status')
  async transitionStatus(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
    @Body() body: { action: 'SUBMIT' | 'REVIEW' | 'LOCK' | 'REOPEN'; reason?: string },
  ) {
    return this.recapService.transitionStatus(req.user, storeId, weekId, body);
  }

  @Post('store/:storeId/week/:weekId/paid-outs')
  async addPaidOut(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
    @Body()
    body: {
      date: string;
      timeOfDay?: string;
      amount: number;
      natureId: string;
      description: string;
      employeeName?: string;
      receiptFileName?: string;
      receiptDataUrl?: string;
      entryType?: string;
    },
  ) {
    return this.recapService.addPaidOut(req.user, storeId, weekId, body);
  }

  @Post('paid-outs/:id/decide')
  async decidePaidOut(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { decision: 'APPROVED' | 'REJECTED'; comment?: string },
  ) {
    return this.recapService.decidePaidOutApproval(req.user, id, body);
  }

  @Patch('paid-outs/:id')
  async updatePaidOut(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.recapService.updatePaidOut(req.user, id, body);
  }

  @Post('paid-outs/:id/void')
  async voidPaidOut(@Request() req: any, @Param('id') id: string, @Body() body: { reason: string }) {
    return this.recapService.voidPaidOut(req.user, id, body);
  }

  @Delete('paid-outs/:id')
  async deletePaidOut(@Request() req: any, @Param('id') id: string) {
    return this.recapService.deletePaidOut(req.user, id);
  }

  @Post('store/:storeId/week/:weekId/paid-ins')
  async addPaidIn(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
    @Body()
    body: {
      date: string;
      timeOfDay?: string;
      amount: number;
      natureId: string;
      description: string;
      notes?: string;
    },
  ) {
    return this.recapService.addPaidIn(req.user, storeId, weekId, body);
  }

  @Patch('paid-ins/:id')
  async updatePaidIn(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.recapService.updatePaidIn(req.user, id, body);
  }

  @Post('paid-ins/:id/void')
  async voidPaidIn(@Request() req: any, @Param('id') id: string, @Body() body: { reason: string }) {
    return this.recapService.voidPaidIn(req.user, id, body);
  }

  @Delete('paid-ins/:id')
  async deletePaidIn(@Request() req: any, @Param('id') id: string) {
    return this.recapService.deletePaidIn(req.user, id);
  }

  @Post('store/:storeId/week/:weekId/deposits')
  async addDeposit(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
    @Body()
    body: {
      date: string;
      depositDue: number;
      depositMade: number;
      comment?: string;
    },
  ) {
    return this.recapService.addCashDeposit(req.user, storeId, weekId, body);
  }

  @Delete('deposits/:id')
  async deleteDeposit(@Request() req: any, @Param('id') id: string) {
    return this.recapService.deleteCashDeposit(req.user, id);
  }

  @Post('store/:storeId/week/:weekId/import-legacy-paid-outs')
  async importLegacyPaidOuts(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Param('weekId') weekId: string,
    @Body()
    body: {
      rows: Array<{
        date: string;
        amount: number;
        rawReason: string;
        description?: string;
        employeeName?: string;
        entryType?: string;
      }>;
    },
  ) {
    return this.recapService.importLegacyPaidOuts(req.user, storeId, weekId, body.rows || []);
  }
}

