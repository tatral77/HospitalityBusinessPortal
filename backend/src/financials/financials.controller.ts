import { Body, Controller, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FinancialsService } from './financials.service';

@UseGuards(JwtAuthGuard)
@Controller('financials')
export class FinancialsController {
  constructor(private readonly financialsService: FinancialsService) {}

  @Get('store/:storeId/dsr')
  async getStoreDsr(@Param('storeId') storeId: string) {
    return this.financialsService.getStoreDsrReports(storeId);
  }

  @Post('dsr')
  async importDsr(@Request() req: any, @Body() body: any) {
    return this.financialsService.importDsrReport(req.user, body);
  }

  @Get('store/:storeId/delivery')
  async getDelivery(@Param('storeId') storeId: string) {
    return this.financialsService.getDeliveryReconciliation(storeId);
  }

  @Post('delivery')
  async importDelivery(@Request() req: any, @Body() body: any) {
    return this.financialsService.importDeliveryPayout(req.user, body);
  }

  @Patch('delivery-orders/:id/dispute')
  async updateDispute(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.financialsService.updateDisputeOrder(req.user, id, body);
  }

  @Get('dfo-invoices')
  async getDfoInvoices(@Query('storeId') storeId?: string) {
    return this.financialsService.getDfoInvoices(storeId);
  }

  @Post('dfo-invoices')
  async createDfoInvoice(@Request() req: any, @Body() body: any) {
    return this.financialsService.createDfoInvoice(req.user, body);
  }

  @Get('pnl')
  async getEntityPnl(@Request() req: any, @Query('entityId') entityId?: string) {
    return this.financialsService.getEntityFinancialsAndPnl(req.user, entityId);
  }

  @Post('bank-txns')
  async createBankTxn(@Request() req: any, @Body() body: any) {
    return this.financialsService.createBankTransaction(req.user, body);
  }
}

