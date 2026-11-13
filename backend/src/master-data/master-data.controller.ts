import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from '../rbac/permissions.guard';
import { ApprovalRulesService } from './approval-rules.service';
import { MasterDataService } from './master-data.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('master-data')
export class MasterDataController {
  constructor(
    private readonly md: MasterDataService,
    private readonly rules: ApprovalRulesService,
  ) {}

  // Approval rules -----------------------------------------------------------
  @Get('approval-rules')
  listRules() {
    return this.rules.list();
  }

  @Put('approval-rules')
  @RequirePermission('approvalrule.manage')
  updateRules(@Request() req: any, @Body() body: { rules: any[] }) {
    return this.rules.update(req.user, body.rules || []);
  }

  // Vendors ------------------------------------------------------------------
  @Get('vendors')
  listVendors(@Query('includeInactive') includeInactive?: string) {
    return this.md.listVendors(includeInactive === 'true');
  }

  @Post('vendors')
  @RequirePermission('vendor.manage')
  createVendor(@Request() req: any, @Body() body: any) {
    return this.md.saveVendor(req.user, body);
  }

  @Patch('vendors/:id')
  @RequirePermission('vendor.manage')
  updateVendor(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.md.saveVendor(req.user, body, id);
  }

  @Post('vendors/:id/accounts')
  @RequirePermission('vendor.manage')
  addAccount(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.md.addVendorAccount(req.user, id, body);
  }

  @Delete('vendor-accounts/:id')
  @RequirePermission('vendor.manage')
  removeAccount(@Request() req: any, @Param('id') id: string) {
    return this.md.removeVendorAccount(req.user, id);
  }

  // GL accounts --------------------------------------------------------------
  @Get('gl-accounts')
  listGl(@Query('includeInactive') includeInactive?: string) {
    return this.md.listGlAccounts(includeInactive === 'true');
  }

  @Post('gl-accounts')
  @RequirePermission('masterdata.manage')
  createGl(@Request() req: any, @Body() body: any) {
    return this.md.saveGlAccount(req.user, body);
  }

  @Patch('gl-accounts/:id')
  @RequirePermission('masterdata.manage')
  updateGl(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.md.saveGlAccount(req.user, body, id);
  }

  // Expense categories -------------------------------------------------------
  @Get('expense-categories')
  listCategories(@Query('includeInactive') includeInactive?: string) {
    return this.md.listCategories(includeInactive === 'true');
  }

  @Post('expense-categories')
  @RequirePermission('masterdata.manage')
  createCategory(@Request() req: any, @Body() body: any) {
    return this.md.saveCategory(req.user, body);
  }

  @Patch('expense-categories/:id')
  @RequirePermission('masterdata.manage')
  updateCategory(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.md.saveCategory(req.user, body, id);
  }

  // Paid-out / paid-in natures -----------------------------------------------
  @Get('natures')
  listNatures() {
    return this.md.listNatures(true);
  }

  @Post('natures/:kind')
  @RequirePermission('masterdata.manage')
  createNature(@Request() req: any, @Param('kind') kind: 'paid-out' | 'paid-in', @Body() body: any) {
    return this.md.saveNature(req.user, kind, body);
  }

  @Patch('natures/:kind/:id')
  @RequirePermission('masterdata.manage')
  updateNature(
    @Request() req: any,
    @Param('kind') kind: 'paid-out' | 'paid-in',
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.md.saveNature(req.user, kind, body, id);
  }

  // Job titles ---------------------------------------------------------------
  @Get('job-titles')
  listJobTitles(@Query('includeInactive') includeInactive?: string) {
    return this.md.listJobTitles(includeInactive === 'true');
  }

  @Post('job-titles')
  @RequirePermission('masterdata.manage')
  createJobTitle(@Request() req: any, @Body() body: any) {
    return this.md.saveJobTitle(req.user, body);
  }

  @Patch('job-titles/:id')
  @RequirePermission('masterdata.manage')
  updateJobTitle(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.md.saveJobTitle(req.user, body, id);
  }

  // Dashboard cards ------------------------------------------------------------
  @Get('dashboard-cards')
  listDashboardCards() {
    return this.md.listDashboardCards();
  }

  @Patch('dashboard-cards/:key')
  @RequirePermission('dashboardcards.manage')
  updateDashboardCard(@Request() req: any, @Param('key') key: string, @Body() body: any) {
    return this.md.saveDashboardCard(req.user, key, body);
  }

  // Stores -------------------------------------------------------------------
  @Get('stores/:id/hours')
  getHours(@Request() req: any, @Param('id') id: string) {
    return this.md.getStoreHours(req.user, id);
  }

  @Put('stores/:id/hours')
  @RequirePermission('store.manage')
  setHours(@Request() req: any, @Param('id') id: string, @Body() body: { days: any[] }) {
    return this.md.setStoreHours(req.user, id, body.days || []);
  }

  @Patch('stores/:id')
  @RequirePermission('store.manage')
  updateStore(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.md.updateStoreSettings(req.user, id, body);
  }
}
