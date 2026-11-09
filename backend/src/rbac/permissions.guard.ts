import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from './rbac.service';

export const PERMISSIONS_KEY = 'required_permissions';

/**
 * Require at least one of the listed permission keys. Use together with
 * JwtAuthGuard, which must run first so req.user is populated:
 *   @UseGuards(JwtAuthGuard, PermissionsGuard)
 *   @RequirePermission('invoice.post')
 */
export const RequirePermission = (...keys: string[]) => SetMetadata(PERMISSIONS_KEY, keys);

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    if (!req.user) throw new UnauthorizedException();
    const perms = await this.rbac.getPermissions(req.user);
    if (required.some((k) => perms.has(k))) return true;
    throw new ForbiddenException(
      `This action requires the ${required.map((k) => `"${k}"`).join(' or ')} permission.`,
    );
  }
}
