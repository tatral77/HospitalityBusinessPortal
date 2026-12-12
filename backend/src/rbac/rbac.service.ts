import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PERMISSIONS, syncPermissionCatalog } from './permission-catalog';

@Injectable()
export class RbacService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit() {
    await syncPermissionCatalog(this.prisma);
  }

  /**
   * Effective permission keys for a user: the custom role's grants when one is
   * assigned, otherwise the system role matching the user's primary role.
   * Cached on the request's user object.
   */
  async getPermissions(user: any): Promise<Set<string>> {
    if (user?._permissions) return user._permissions;
    const roleKeyOrId = user.customRoleId
      ? { id: user.customRoleId }
      : { key: user.primaryRole as string };
    const role = await this.prisma.roleDefinition.findUnique({
      where: roleKeyOrId as any,
      include: { permissions: true },
    });
    const keys = new Set<string>((role?.permissions || []).map((p) => p.permissionKey));
    // The Owner can never lock themselves out of role management.
    if (user.primaryRole === Role.OWNER) keys.add('role.manage');
    if (user) user._permissions = keys;
    return keys;
  }

  async hasPermission(user: any, key: string) {
    return (await this.getPermissions(user)).has(key);
  }

  async assertPermission(user: any, key: string, message?: string) {
    if (!(await this.hasPermission(user, key))) {
      const def = PERMISSIONS.find((p) => p.key === key);
      throw new ForbiddenException(
        message || `Your role does not have the "${def?.label || key}" permission.`,
      );
    }
  }

  async describeMe(user: any) {
    const permissions = Array.from(await this.getPermissions(user)).sort();
    const role = user.customRoleId
      ? await this.prisma.roleDefinition.findUnique({ where: { id: user.customRoleId } })
      : await this.prisma.roleDefinition.findUnique({ where: { key: user.primaryRole } });
    return {
      roleKey: role?.key || user.primaryRole,
      roleName: role?.name || user.primaryRole,
      baseRole: user.primaryRole,
      permissions,
    };
  }

  listPermissions() {
    return this.prisma.permission.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async listRoles() {
    const roles = await this.prisma.roleDefinition.findMany({
      include: {
        permissions: true,
        _count: { select: { users: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    const systemUserCounts = await this.prisma.user.groupBy({
      by: ['primaryRole'],
      where: { customRoleId: null },
      _count: { _all: true },
    });
    const countByRole = new Map(systemUserCounts.map((r) => [r.primaryRole as string, r._count._all]));
    return roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      baseRole: r.baseRole,
      permissionKeys: r.permissions.map((p) => p.permissionKey),
      userCount: r.isSystem ? countByRole.get(r.key) || 0 : r._count.users,
    }));
  }

  async createRole(
    actor: any,
    dto: { name: string; description?: string; baseRole: Role; copyFromRoleId?: string },
  ) {
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Role name is required.');
    if (!Object.values(Role).includes(dto.baseRole)) {
      throw new BadRequestException('A valid base role is required.');
    }
    const key = `CUSTOM_${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
    if (await this.prisma.roleDefinition.findUnique({ where: { key } })) {
      throw new BadRequestException(`A role named "${name}" already exists.`);
    }

    let permissionKeys: string[] = [];
    if (dto.copyFromRoleId) {
      const src = await this.prisma.roleDefinition.findUnique({
        where: { id: dto.copyFromRoleId },
        include: { permissions: true },
      });
      permissionKeys = (src?.permissions || []).map((p) => p.permissionKey);
    } else {
      const base = await this.prisma.roleDefinition.findUnique({
        where: { key: dto.baseRole },
        include: { permissions: true },
      });
      permissionKeys = (base?.permissions || []).map((p) => p.permissionKey);
    }

    const created = await this.prisma.roleDefinition.create({
      data: {
        key,
        name,
        description: dto.description?.trim() || null,
        isSystem: false,
        baseRole: dto.baseRole,
        permissions: { create: permissionKeys.map((k) => ({ permissionKey: k })) },
      },
    });
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'ROLE',
      objectId: created.id,
      action: 'CREATE_ROLE',
      newValue: { name, baseRole: dto.baseRole, permissionKeys },
    });
    return created;
  }

  async updateRole(actor: any, roleId: string, dto: { name?: string; description?: string; baseRole?: Role }) {
    const role = await this.prisma.roleDefinition.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException('Role not found.');
    if (role.isSystem && dto.baseRole && dto.baseRole !== role.baseRole) {
      throw new BadRequestException('The base role of a system role cannot be changed.');
    }
    const updated = await this.prisma.roleDefinition.update({
      where: { id: roleId },
      data: {
        name: dto.name?.trim() || role.name,
        description: dto.description !== undefined ? dto.description : role.description,
        baseRole: dto.baseRole || role.baseRole,
      },
    });
    if (dto.baseRole && dto.baseRole !== role.baseRole) {
      await this.prisma.user.updateMany({
        where: { customRoleId: roleId },
        data: { primaryRole: dto.baseRole },
      });
    }
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'ROLE',
      objectId: roleId,
      action: 'UPDATE_ROLE',
      oldValue: role,
      newValue: dto,
    });
    return updated;
  }

  async setRolePermissions(actor: any, roleId: string, permissionKeys: string[]) {
    const role = await this.prisma.roleDefinition.findUnique({
      where: { id: roleId },
      include: { permissions: true },
    });
    if (!role) throw new NotFoundException('Role not found.');
    const valid = new Set(PERMISSIONS.map((p) => p.key));
    const unknown = (permissionKeys || []).filter((k) => !valid.has(k));
    if (unknown.length) throw new BadRequestException(`Unknown permission(s): ${unknown.join(', ')}`);
    const keys = Array.from(new Set(permissionKeys));
    if (role.key === Role.OWNER && !keys.includes('role.manage')) {
      throw new BadRequestException('The Owner role must keep "Manage roles and permissions".');
    }

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      this.prisma.rolePermission.createMany({
        data: keys.map((k) => ({ roleId, permissionKey: k })),
      }),
    ]);
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'ROLE',
      objectId: roleId,
      action: 'SET_ROLE_PERMISSIONS',
      oldValue: role.permissions.map((p) => p.permissionKey),
      newValue: keys,
    });
    return { roleId, permissionKeys: keys };
  }

  async deleteRole(actor: any, roleId: string) {
    const role = await this.prisma.roleDefinition.findUnique({
      where: { id: roleId },
      include: { _count: { select: { users: true } } },
    });
    if (!role) throw new NotFoundException('Role not found.');
    if (role.isSystem) throw new BadRequestException('System roles cannot be deleted.');
    if (role._count.users > 0) {
      throw new BadRequestException(
        `${role._count.users} user(s) still have this role. Reassign them first.`,
      );
    }
    await this.prisma.roleDefinition.delete({ where: { id: roleId } });
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'ROLE',
      objectId: roleId,
      action: 'DELETE_ROLE',
      oldValue: { key: role.key, name: role.name },
    });
    return { deleted: true };
  }

  /** Assign a role (system or custom) to a user. Custom roles set the user's base role too. */
  async assignUserRole(actor: any, userId: string, roleId: string) {
    const [user, role] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.roleDefinition.findUnique({ where: { id: roleId } }),
    ]);
    if (!user) throw new NotFoundException('User not found.');
    if (!role) throw new NotFoundException('Role not found.');
    if (user.id === actor.id && user.primaryRole === Role.OWNER && role.baseRole !== Role.OWNER) {
      throw new BadRequestException('You cannot remove your own Owner role.');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        primaryRole: role.baseRole,
        customRoleId: role.isSystem ? null : role.id,
      },
      select: { id: true, name: true, email: true, primaryRole: true, customRoleId: true },
    });
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'USER',
      objectId: userId,
      action: 'ASSIGN_ROLE',
      oldValue: { primaryRole: user.primaryRole, customRoleId: user.customRoleId },
      newValue: { primaryRole: updated.primaryRole, customRoleId: updated.customRoleId, roleName: role.name },
    });
    return updated;
  }

  /** Users who hold a given permission and can see the store (used for notifications). */
  async usersWithPermission(permissionKey: string, storeId?: string | null) {
    const roles = await this.prisma.roleDefinition.findMany({
      where: { permissions: { some: { permissionKey } } },
    });
    const systemKeys = roles.filter((r) => r.isSystem).map((r) => r.key as Role);
    const customIds = roles.filter((r) => !r.isSystem).map((r) => r.id);
    const users = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          { customRoleId: null, primaryRole: { in: systemKeys } },
          ...(customIds.length ? [{ customRoleId: { in: customIds } }] : []),
        ],
      },
      include: { storeRoles: true },
    });
    if (!storeId) return users;
    const allStoreRoles: Role[] = [Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT];
    return users.filter(
      (u) => allStoreRoles.includes(u.primaryRole) || u.storeRoles.some((sr) => sr.storeId === storeId),
    );
  }
}
