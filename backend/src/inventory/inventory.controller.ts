import { Body, Controller, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { InventoryService } from './inventory.service';

@UseGuards(JwtAuthGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('items')
  async listItems(
    @Query('homeArea') homeArea?: string,
    @Query('category') category?: string,
    @Query('vendorName') vendorName?: string,
  ) {
    return this.inventoryService.listItems({ homeArea, category, vendorName });
  }

  @Post('items/import-guide')
  async importOrderGuide(@Request() req: any, @Body() body: any) {
    return this.inventoryService.importOrderGuide(req.user, body);
  }

  @Patch('items/:id/produce-price')
  async updateProducePrice(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { casePrice: number; partialUnit?: string; partialPrice?: number },
  ) {
    return this.inventoryService.updateProducePrice(req.user, id, body);
  }

  @Get('store/:storeId/invoices')
  async listInvoices(@Request() req: any, @Param('storeId') storeId: string) {
    return this.inventoryService.listInvoices(req.user, storeId);
  }

  @Post('invoices')
  async createInvoice(@Request() req: any, @Body() body: any) {
    return this.inventoryService.createInvoice(req.user, body);
  }

  @Get('store/:storeId/count')
  async getMonthlyCount(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    return this.inventoryService.getOrCreateMonthlyCount(
      req.user,
      storeId,
      Number(year || 2026),
      Number(month || 11),
    );
  }

  @Post('count/:countId/lines')
  async upsertCountLine(
    @Request() req: any,
    @Param('countId') countId: string,
    @Body() body: { itemId: string; location: string; boxes: number; packets: number },
  ) {
    return this.inventoryService.upsertCountLine(req.user, countId, body);
  }

  @Patch('count/:countId/header')
  async updateCountHeader(@Request() req: any, @Param('countId') countId: string, @Body() body: any) {
    return this.inventoryService.updateCountHeader(req.user, countId, body);
  }

  @Get('store/:storeId/suggested-orders')
  async getSuggestedOrders(
    @Request() req: any,
    @Param('storeId') storeId: string,
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    return this.inventoryService.getSuggestedOrderGuide(
      req.user,
      storeId,
      Number(year || 2026),
      Number(month || 11),
    );
  }

  @Get('store/:storeId/waste')
  async listWasteLogs(@Request() req: any, @Param('storeId') storeId: string) {
    return this.inventoryService.listWasteLogs(req.user, storeId);
  }

  @Post('waste')
  async createWasteLog(@Request() req: any, @Body() body: any) {
    return this.inventoryService.createWasteLog(req.user, body);
  }

  @Get('store/:storeId/transfers')
  async listTransfers(@Request() req: any, @Param('storeId') storeId: string) {
    return this.inventoryService.listTransfers(req.user, storeId);
  }

  @Post('transfers')
  async createTransfer(@Request() req: any, @Body() body: any) {
    return this.inventoryService.createStoreTransfer(req.user, body);
  }
}

