import { Body, Controller, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ExpensesService } from './expenses.service';

@UseGuards(JwtAuthGuard)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  async list(@Request() req: any, @Query('storeId') storeId?: string) {
    return this.expensesService.listExpenses(req.user, storeId);
  }

  @Post()
  async create(
    @Request() req: any,
    @Body()
    body: {
      storeId: string;
      vendor: string;
      category: string;
      description: string;
      amount: number;
      invoiceNumber?: string;
      receiptFileName?: string;
      ownerNote?: string;
    },
  ) {
    return this.expensesService.createExpenseRequest(req.user, body);
  }

  @Post(':id/decide')
  async decide(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { decision: 'APPROVED' | 'REJECTED'; comment?: string },
  ) {
    return this.expensesService.decideExpense(req.user, id, body);
  }

  @Post(':id/pay')
  async markPaid(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { paymentMethod: string; paymentRef: string; paidOn?: string },
  ) {
    return this.expensesService.markPaid(req.user, id, body);
  }

  @Post(':id/book')
  async markBooked(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { glCode: string },
  ) {
    return this.expensesService.markBooked(req.user, id, body);
  }
}

