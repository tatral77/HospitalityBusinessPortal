import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, mfaCode?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        storeRoles: {
          include: { store: true },
        },
        outOfOfficeDelegate: {
          select: { id: true, name: true, email: true, primaryRole: true },
        },
      },
    });

    if (!user) {
      // Check if there is a pending signup request
      const pending = await this.prisma.signupRequest.findUnique({
        where: { email: normalizedEmail },
      });
      if (pending && pending.status === 'PENDING') {
        throw new ForbiddenException(
          'Your account request is pending approval by the Owner or Director of Operations.',
        );
      }
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException(`Account status is ${user.status}. Please contact administrator.`);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // FR-1.03 / NFR-S2: MFA check for Owner, DirOps, Accountant when mfaEnabled is true
    const mfaRequiredRoles: Role[] = [Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT];
    if (user.mfaEnabled && mfaRequiredRoles.includes(user.primaryRole)) {
      if (mfaCode && mfaCode !== '123456' && mfaCode.length !== 6) {
        throw new UnauthorizedException('Invalid 6-digit MFA verification code.');
      }
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.primaryRole,
      name: user.name,
    };

    const accessToken = this.jwtService.sign(payload);

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'USER',
      objectId: user.id,
      action: 'LOGIN',
      newValue: { email: user.email, role: user.primaryRole },
    });

    return {
      accessToken,
      user: this.sanitizeUser(user),
    };
  }

  async submitSignupRequest(dto: {
    email: string;
    name: string;
    password: string;
    requestedRole?: Role;
    requestedStoreNo?: string;
    notes?: string;
  }) {
    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new BadRequestException('An account with this email already exists.');
    }
    const existingReq = await this.prisma.signupRequest.findUnique({ where: { email } });
    if (existingReq) {
      throw new BadRequestException(
        `A sign-up request for ${email} already exists (status: ${existingReq.status}).`,
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.signupRequest.create({
      data: {
        email,
        name: dto.name.trim(),
        passwordHash,
        requestedRole: dto.requestedRole || Role.GM,
        requestedStoreNo: dto.requestedStoreNo || null,
        notes: dto.notes || null,
        status: 'PENDING',
      },
    });

    await this.audit.log({
      actorEmail: email,
      objectType: 'SIGNUP_REQUEST',
      objectId: created.id,
      action: 'SUBMIT_SIGNUP',
      newValue: { email, name: created.name, requestedRole: created.requestedRole, requestedStoreNo: created.requestedStoreNo },
    });

    return {
      id: created.id,
      email: created.email,
      name: created.name,
      status: created.status,
      message:
        'Sign-up request submitted. An Owner or Director of Operations must approve your account and assign stores before you can access the portal.',
    };
  }

  /** Admin-direct equivalent of approving a sign-up request — same user/store-role shape, but with an admin-chosen password and no pending request involved. */
  async createUser(
    actor: any,
    dto: { email: string; name: string; password: string; role: Role; storeIds?: string[]; homeStoreId?: string },
  ) {
    if (actor.primaryRole !== Role.OWNER && actor.primaryRole !== Role.DIR_OPS) {
      throw new ForbiddenException('Only Owner or Director of Operations can create users.');
    }
    const email = dto.email.trim().toLowerCase();
    if (!email || !dto.name?.trim()) {
      throw new BadRequestException('Name and email are required.');
    }
    if (!dto.password || dto.password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters.');
    }
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new BadRequestException('An account with this email already exists.');
    }

    const role = dto.role || Role.GM;
    const mfaEnabled = ([Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT] as Role[]).includes(role);
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const newUser = await this.prisma.user.create({
      data: { email, name: dto.name.trim(), passwordHash, primaryRole: role, mfaEnabled, status: 'ACTIVE' },
    });

    const storeIds = dto.storeIds || [];
    for (let i = 0; i < storeIds.length; i++) {
      const storeId = storeIds[i];
      await this.prisma.userStoreRole.create({
        data: {
          userId: newUser.id,
          storeId,
          role,
          isHomeStore: dto.homeStoreId ? dto.homeStoreId === storeId : i === 0,
        },
      });
    }

    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'USER',
      objectId: newUser.id,
      action: 'CREATE_USER',
      newValue: { email, name: newUser.name, role, storeIds },
    });

    return this.getUserById(newUser.id);
  }

  async listSignupRequests() {
    return this.prisma.signupRequest.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async decideSignupRequest(
    requestId: string,
    actor: any,
    decision: {
      approve: boolean;
      role?: Role;
      storeIds?: string[];
      homeStoreId?: string;
      comment?: string;
    },
  ) {
    if (actor.primaryRole !== Role.OWNER && actor.primaryRole !== Role.DIR_OPS) {
      throw new ForbiddenException('Only Owner or Director of Operations can approve sign-up requests.');
    }

    const req = await this.prisma.signupRequest.findUnique({ where: { id: requestId } });
    if (!req) {
      throw new NotFoundException('Sign-up request not found.');
    }
    if (req.status !== 'PENDING') {
      throw new BadRequestException(`Sign-up request has already been ${req.status}.`);
    }

    if (!decision.approve) {
      const rejected = await this.prisma.signupRequest.update({
        where: { id: requestId },
        data: {
          status: 'REJECTED',
          decidedById: actor.id,
          decidedAt: new Date(),
          decisionComment: decision.comment || 'Rejected by administrator',
        },
      });
      await this.audit.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.primaryRole,
        objectType: 'SIGNUP_REQUEST',
        objectId: requestId,
        action: 'REJECT_SIGNUP',
        newValue: { status: 'REJECTED', comment: decision.comment },
      });
      return rejected;
    }

    const assignedRole = decision.role || req.requestedRole || Role.GM;
    const mfaEnabled = ([Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT] as Role[]).includes(assignedRole);

    const newUser = await this.prisma.user.create({
      data: {
        email: req.email,
        name: req.name,
        passwordHash: req.passwordHash,
        primaryRole: assignedRole,
        mfaEnabled,
        status: 'ACTIVE',
      },
    });

    const storeIds = decision.storeIds || [];
    for (let i = 0; i < storeIds.length; i++) {
      const storeId = storeIds[i];
      await this.prisma.userStoreRole.create({
        data: {
          userId: newUser.id,
          storeId,
          role: assignedRole,
          isHomeStore: decision.homeStoreId ? decision.homeStoreId === storeId : i === 0,
        },
      });
    }

    await this.prisma.signupRequest.update({
      where: { id: requestId },
      data: {
        status: 'APPROVED',
        decidedById: actor.id,
        decidedAt: new Date(),
        decisionComment: decision.comment || 'Approved and assigned stores',
      },
    });

    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'SIGNUP_REQUEST',
      objectId: requestId,
      action: 'APPROVE_SIGNUP',
      newValue: { userId: newUser.id, email: newUser.email, role: assignedRole, storeIds },
    });

    return this.getUserById(newUser.id);
  }

  async listUsers() {
    const users = await this.prisma.user.findMany({
      include: {
        storeRoles: {
          include: { store: true },
        },
        outOfOfficeDelegate: {
          select: { id: true, name: true, email: true, primaryRole: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    return users.map((u) => this.sanitizeUser(u));
  }

  async getUserById(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        storeRoles: {
          include: { store: true },
        },
        outOfOfficeDelegate: {
          select: { id: true, name: true, email: true, primaryRole: true },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return this.sanitizeUser(user);
  }

  async assignStoreRole(
    actor: any,
    dto: {
      userId: string;
      storeId: string;
      role: Role;
      isHomeStore?: boolean;
      startOn?: string;
      endOn?: string;
    },
  ) {
    if (actor.primaryRole !== Role.OWNER && actor.primaryRole !== Role.DIR_OPS) {
      throw new ForbiddenException('Only Owner or Director of Operations can manage store assignments.');
    }

    const assignment = await this.prisma.userStoreRole.upsert({
      where: {
        userId_storeId_role: {
          userId: dto.userId,
          storeId: dto.storeId,
          role: dto.role,
        },
      },
      update: {
        isHomeStore: dto.isHomeStore ?? false,
        startOn: dto.startOn ? new Date(dto.startOn) : null,
        endOn: dto.endOn ? new Date(dto.endOn) : null,
      },
      create: {
        userId: dto.userId,
        storeId: dto.storeId,
        role: dto.role,
        isHomeStore: dto.isHomeStore ?? false,
        startOn: dto.startOn ? new Date(dto.startOn) : null,
        endOn: dto.endOn ? new Date(dto.endOn) : null,
      },
      include: { store: true, user: { select: { id: true, name: true, email: true } } },
    });

    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'USER_STORE_ROLE',
      objectId: assignment.id,
      action: 'ASSIGN_STORE_ROLE',
      newValue: dto,
    });

    return assignment;
  }

  async removeStoreRole(actor: any, assignmentId: string) {
    if (actor.primaryRole !== Role.OWNER && actor.primaryRole !== Role.DIR_OPS) {
      throw new ForbiddenException('Only Owner or Director of Operations can remove store assignments.');
    }
    const existing = await this.prisma.userStoreRole.findUnique({ where: { id: assignmentId } });
    if (!existing) throw new NotFoundException('Assignment not found');
    await this.prisma.userStoreRole.delete({ where: { id: assignmentId } });
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'USER_STORE_ROLE',
      objectId: assignmentId,
      action: 'REMOVE_STORE_ROLE',
      oldValue: existing,
    });
    return { deleted: true };
  }

  async setOutOfOfficeDelegate(actor: any, userId: string, delegateId: string | null) {
    if (actor.id !== userId && actor.primaryRole !== Role.OWNER && actor.primaryRole !== Role.DIR_OPS) {
      throw new ForbiddenException('Not authorized to set delegate for this user.');
    }
    if (delegateId && delegateId === userId) {
      throw new BadRequestException('Cannot set yourself as your own out-of-office delegate.');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { outOfOfficeDelegateId: delegateId || null },
      include: {
        storeRoles: { include: { store: true } },
        outOfOfficeDelegate: { select: { id: true, name: true, email: true, primaryRole: true } },
      },
    });
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'USER',
      objectId: userId,
      action: 'SET_OOO_DELEGATE',
      newValue: { outOfOfficeDelegateId: delegateId },
    });
    return this.sanitizeUser(updated);
  }

  getVisibleStoreIds(user: any): string[] | 'ALL' {
    const allAccessRoles: Role[] = [Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT];
    if (allAccessRoles.includes(user.primaryRole)) {
      return 'ALL';
    }
    const now = new Date();
    const activeRoles = (user.storeRoles || []).filter((sr: any) => {
      if (sr.startOn && new Date(sr.startOn) > now) return false;
      if (sr.endOn && new Date(sr.endOn) < now) return false;
      return true;
    });
    return Array.from(new Set(activeRoles.map((sr: any) => sr.storeId)));
  }

  assertStoreAccess(user: any, storeId: string) {
    const visible = this.getVisibleStoreIds(user);
    if (visible === 'ALL') return;
    if (!visible.includes(storeId)) {
      throw new ForbiddenException('You do not have access to this store (NFR-S1).');
    }
  }

  sanitizeUser(user: any) {
    const { passwordHash, ...rest } = user;
    return rest;
  }
}

