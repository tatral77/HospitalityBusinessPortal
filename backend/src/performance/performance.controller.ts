import { Body, Controller, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PerformanceService } from './performance.service';

@UseGuards(JwtAuthGuard)
@Controller('performance')
export class PerformanceController {
  constructor(private readonly performanceService: PerformanceService) {}

  @Get('scorecard')
  async getScorecard(@Query('storeId') storeId?: string) {
    return this.performanceService.getPortfolioScorecardAndReviews(storeId);
  }

  @Post('action-tasks')
  async createTask(@Request() req: any, @Body() body: any) {
    return this.performanceService.createActionPlanTask(req.user, body);
  }

  @Patch('action-tasks/:id/status')
  async updateTaskStatus(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.performanceService.updateActionPlanStatus(req.user, id, body.status);
  }

  @Post('reviews/:id/respond')
  async respondToReview(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { responseText: string },
  ) {
    return this.performanceService.respondToReview(req.user, id, body.responseText);
  }

  @Get('facilities')
  async getFacilities(@Query('storeId') storeId?: string) {
    return this.performanceService.getFacilitiesAndCompliance(storeId);
  }

  @Post('work-orders')
  async createWorkOrder(@Request() req: any, @Body() body: any) {
    return this.performanceService.createWorkOrder(req.user, body);
  }

  @Get('growth')
  async getGrowth(@Query('storeId') storeId?: string) {
    return this.performanceService.getGrowthAndMarketing(storeId);
  }

  @Patch('acquisitions/:id/checklist')
  async toggleChecklist(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { itemIndex: number },
  ) {
    return this.performanceService.toggleAcquisitionChecklistItem(req.user, id, body.itemIndex);
  }
}

