import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntryInput {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  objectType: string;
  objectId: string;
  action: string;
  oldValue?: any;
  newValue?: any;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntryInput) {
    return this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId || null,
        actorEmail: entry.actorEmail || null,
        actorRole: entry.actorRole || null,
        objectType: entry.objectType,
        objectId: entry.objectId,
        action: entry.action,
        oldValue: entry.oldValue !== undefined ? entry.oldValue : undefined,
        newValue: entry.newValue !== undefined ? entry.newValue : undefined,
      },
    });
  }

  async findAll(params?: { objectType?: string; objectId?: string; limit?: number }) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(params?.objectType ? { objectType: params.objectType } : {}),
        ...(params?.objectId ? { objectId: params.objectId } : {}),
      },
      include: {
        actor: {
          select: { id: true, name: true, email: true, primaryRole: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: params?.limit || 100,
    });
  }
}

