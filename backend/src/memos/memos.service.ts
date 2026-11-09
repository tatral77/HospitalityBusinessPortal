import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class MemosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  async listMemos(user: any) {
    const visible = this.auth.getVisibleStoreIds(user);
    const memos = await this.prisma.memo.findMany({
      include: {
        author: { select: { id: true, name: true, email: true, primaryRole: true } },
        acks: {
          include: {
            user: { select: { id: true, name: true, email: true, primaryRole: true } },
            store: { select: { id: true, storeNo: true, name: true, city: true } },
          },
          orderBy: { readAt: 'desc' },
        },
      },
      orderBy: { publishedAt: 'desc' },
    });

    if (visible === 'ALL') {
      return memos;
    }

    return memos.filter(
      (m) => m.targetAllStores || m.storeIds.some((sid) => visible.includes(sid)),
    );
  }

  async createMemo(
    user: any,
    dto: {
      title: string;
      body: string;
      priority?: string;
      targetAllStores: boolean;
      storeIds?: string[];
      signedByName?: string;
      signedByTitle?: string;
    },
  ) {
    if (user.primaryRole !== Role.DIR_OPS && user.primaryRole !== Role.OWNER) {
      throw new ForbiddenException(
        'Only the Director of Operations or Owner can publish staff memos (FR-1.25).',
      );
    }

    const created = await this.prisma.memo.create({
      data: {
        title: dto.title.trim(),
        body: dto.body.trim(),
        priority: dto.priority || 'NORMAL',
        targetAllStores: dto.targetAllStores,
        storeIds: dto.targetAllStores ? [] : dto.storeIds || [],
        signedByName: dto.signedByName?.trim() || user.name,
        signedByTitle:
          dto.signedByTitle?.trim() ||
          (user.primaryRole === Role.DIR_OPS ? 'Director of Operations' : 'Owner'),
        authorId: user.id,
      },
      include: {
        author: { select: { id: true, name: true, email: true } },
        acks: true,
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'MEMO',
      objectId: created.id,
      action: 'PUBLISH_MEMO',
      newValue: {
        title: created.title,
        targetAllStores: created.targetAllStores,
        storeIds: created.storeIds,
      },
    });

    return created;
  }

  async acknowledgeMemo(user: any, memoId: string, dto: { storeId?: string; ackNote?: string }) {
    const memo = await this.prisma.memo.findUnique({ where: { id: memoId } });
    if (!memo) throw new NotFoundException('Memo not found.');

    const ack = await this.prisma.memoAck.upsert({
      where: {
        memoId_userId: {
          memoId,
          userId: user.id,
        },
      },
      update: {
        readAt: new Date(),
        storeId: dto.storeId || null,
        ackNote: dto.ackNote?.trim() || 'Read and acknowledged',
      },
      create: {
        memoId,
        userId: user.id,
        storeId: dto.storeId || null,
        ackNote: dto.ackNote?.trim() || 'Read and acknowledged',
      },
      include: {
        user: { select: { id: true, name: true, email: true, primaryRole: true } },
        store: { select: { id: true, storeNo: true, name: true, city: true } },
      },
    });

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: 'MEMO',
      objectId: memoId,
      action: 'ACKNOWLEDGE_MEMO',
      newValue: { userId: user.id, storeId: dto.storeId, ackNote: ack.ackNote },
    });

    return ack;
  }
}

