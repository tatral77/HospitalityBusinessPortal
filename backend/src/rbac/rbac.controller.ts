import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Request, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermission } from './permissions.guard';
import { RbacService } from './rbac.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('rbac')
export class RbacController {
  constructor(private readonly rbac: RbacService) {}

  @Get('me')
  me(@Request() req: any) {
    return this.rbac.describeMe(req.user);
  }

  @Get('permissions')
  @RequirePermission('role.manage', 'user.manage')
  listPermissions() {
    return this.rbac.listPermissions();
  }

  @Get('roles')
  @RequirePermission('role.manage', 'user.manage')
  listRoles() {
    return this.rbac.listRoles();
  }

  @Post('roles')
  @RequirePermission('role.manage')
  createRole(
    @Request() req: any,
    @Body() body: { name: string; description?: string; baseRole: Role; copyFromRoleId?: string },
  ) {
    return this.rbac.createRole(req.user, body);
  }

  @Patch('roles/:id')
  @RequirePermission('role.manage')
  updateRole(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; baseRole?: Role },
  ) {
    return this.rbac.updateRole(req.user, id, body);
  }

  @Put('roles/:id/permissions')
  @RequirePermission('role.manage')
  setPermissions(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { permissionKeys: string[] },
  ) {
    return this.rbac.setRolePermissions(req.user, id, body.permissionKeys || []);
  }

  @Delete('roles/:id')
  @RequirePermission('role.manage')
  deleteRole(@Request() req: any, @Param('id') id: string) {
    return this.rbac.deleteRole(req.user, id);
  }

  @Patch('users/:id/role')
  @RequirePermission('user.manage')
  assignUserRole(@Request() req: any, @Param('id') id: string, @Body() body: { roleId: string }) {
    return this.rbac.assignUserRole(req.user, id, body.roleId);
  }
}
