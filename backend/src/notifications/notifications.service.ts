import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ApprovalLevel, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from './mail.service';

export interface NotificationInput {
  type: string;
  title: string;
  body: string;
  link?: string;
  storeId?: string | null;
}

const ALL_STORE_ROLES: Role[] = [Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT];

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Create in-app notifications (and optionally email) for the given users. Never throws. */
  async notifyUsers(userIds: string[], input: NotificationInput, opts: { email?: boolean; excludeUserId?: string } = {}) {
    const ids = Array.from(new Set(userIds.filter((id) => id && id !== opts.excludeUserId)));
    if (ids.length === 0) return 0;
    try {
      const users = await this.prisma.user.findMany({
        where: { id: { in: ids }, status: 'ACTIVE' },
        select: { id: true, email: true },
      });
      const emailed = opts.email
        ? await this.mail.send(
            users.map((u) => u.email),
            input.title,
            `${input.body}\n\nOpen the portal: ${(process.env.PORTAL_URL || 'http://localhost:3000') + (input.link || '/portal')}`,
          )
        : false;
      await this.prisma.notification.createMany({
        data: users.map((u) => ({
          userId: u.id,
          type: input.type,
          title: input.title,
          body: input.body,
          link: input.link || null,
          storeId: input.storeId || null,
          emailedAt: emailed ? new Date() : null,
        })),
      });
      return users.length;
    } catch (err: any) {
      this.logger.warn(`Notification "${input.type}" failed: ${err?.message || err}`);
      return 0;
    }
  }

  /** Users with one of `roles` who can see `storeId` (company-wide roles always can). */
  async usersForRoles(roles: Role[], storeId?: string | null) {
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', primaryRole: { in: roles } },
      include: { storeRoles: true },
    });
    if (!storeId) return users;
    return users.filter(
      (u) => ALL_STORE_ROLES.includes(u.primaryRole) || u.storeRoles.some((sr) => sr.storeId === storeId),
    );
  }

  async notifyRoles(roles: Role[], storeId: string | null, input: NotificationInput, opts: { email?: boolean; excludeUserId?: string } = {}) {
    const users = await this.usersForRoles(roles, storeId);
    return this.notifyUsers(users.map((u) => u.id), { ...input, storeId }, opts);
  }

  /** Approvers for an approval level at a store, including out-of-office delegates. */
  async notifyApprovers(level: ApprovalLevel, storeId: string, input: NotificationInput, excludeUserId?: string) {
    const roles: Role[] =
      level === ApprovalLevel.OWNER
        ? [Role.OWNER]
        : level === ApprovalLevel.DIR_OPS
          ? [Role.DIR_OPS, Role.OWNER]
          : [Role.GM, Role.MUM, Role.DIR_OPS];
    const approvers = await this.usersForRoles(roles, storeId);
    const delegateIds = approvers.map((u) => u.outOfOfficeDelegateId).filter(Boolean) as string[];
    return this.notifyUsers(
      [...approvers.map((u) => u.id), ...delegateIds],
      { ...input, storeId },
      { email: level !== ApprovalLevel.GM, excludeUserId },
    );
  }

  list(user: any, opts: { unreadOnly?: boolean; limit?: number }) {
    return this.prisma.notification.findMany({
      where: { userId: user.id, ...(opts.unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take: Math.min(opts.limit || 50, 200),
    });
  }

  async unreadCount(user: any) {
    const count = await this.prisma.notification.count({ where: { userId: user.id, readAt: null } });
    return { count };
  }

  async markRead(user: any, id: string) {
    const n = await this.prisma.notification.findUnique({ where: { id } });
    if (!n || n.userId !== user.id) throw new NotFoundException('Notification not found.');
    return this.prisma.notification.update({
      where: { id },
      data: { readAt: n.readAt || new Date() },
    });
  }

  async markAllRead(user: any) {
    const res = await this.prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: res.count };
  }
}
