import { Body, Controller, Delete, Get, Param, Patch, Post, Request, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RbacService } from '../rbac/rbac.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly rbac: RbacService,
  ) {}

  @Post('login')
  async login(@Body() body: { email: string; password: string; mfaCode?: string }) {
    return this.authService.login(body.email, body.password, body.mfaCode);
  }

  @Post('signup')
  async signup(
    @Body()
    body: {
      email: string;
      name: string;
      password: string;
      requestedRole?: Role;
      requestedStoreNo?: string;
      notes?: string;
    },
  ) {
    return this.authService.submitSignupRequest(body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Request() req: any) {
    const [user, access] = await Promise.all([
      this.authService.getUserById(req.user.id),
      this.rbac.describeMe(req.user),
    ]);
    return { ...user, roleName: access.roleName, permissions: access.permissions };
  }

  @UseGuards(JwtAuthGuard)
  @Get('users')
  async listUsers() {
    return this.authService.listUsers();
  }

  @UseGuards(JwtAuthGuard)
  @Get('signup-requests')
  async listSignupRequests() {
    return this.authService.listSignupRequests();
  }

  /** Admin-direct creation (no self-signup round trip) — Owner/Director of Ops only, enforced in the service. */
  @UseGuards(JwtAuthGuard)
  @Post('users')
  async createUser(
    @Request() req: any,
    @Body()
    body: {
      email: string;
      name: string;
      password: string;
      role: Role;
      storeIds?: string[];
      homeStoreId?: string;
    },
  ) {
    return this.authService.createUser(req.user, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('signup-requests/:id/decide')
  async decideSignupRequest(
    @Param('id') id: string,
    @Request() req: any,
    @Body()
    body: {
      approve: boolean;
      role?: Role;
      storeIds?: string[];
      homeStoreId?: string;
      comment?: string;
    },
  ) {
    return this.authService.decideSignupRequest(id, req.user, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('store-assignments')
  async assignStoreRole(
    @Request() req: any,
    @Body()
    body: {
      userId: string;
      storeId: string;
      role: Role;
      isHomeStore?: boolean;
      startOn?: string;
      endOn?: string;
    },
  ) {
    return this.authService.assignStoreRole(req.user, body);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('store-assignments/:id')
  async removeStoreRole(@Request() req: any, @Param('id') id: string) {
    return this.authService.removeStoreRole(req.user, id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('users/:id/delegate')
  async setDelegate(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { delegateId: string | null },
  ) {
    return this.authService.setOutOfOfficeDelegate(req.user, id, body.delegateId);
  }
}

