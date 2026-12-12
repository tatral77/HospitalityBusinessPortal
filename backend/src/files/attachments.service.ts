import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { StorageService } from './storage.service';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export const ATTACHABLE_TYPES = ['PAID_OUT', 'EXPENSE_REQUEST', 'VENDOR_INVOICE', 'WASTE_LOG', 'WORK_ORDER'] as const;

export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly storage: StorageService,
  ) {}

  /** Store id that owns an object, used for store-level access checks. */
  async resolveStoreId(objectType: string, objectId: string): Promise<string> {
    let rec: { storeId: string } | null = null;
    switch (objectType) {
      case 'PAID_OUT':
        rec = await this.prisma.paidOut.findUnique({ where: { id: objectId }, select: { storeId: true } });
        break;
      case 'EXPENSE_REQUEST':
        rec = await this.prisma.expenseRequest.findUnique({ where: { id: objectId }, select: { storeId: true } });
        break;
      case 'VENDOR_INVOICE':
        rec = await this.prisma.vendorInvoice.findUnique({ where: { id: objectId }, select: { storeId: true } });
        break;
      case 'WASTE_LOG':
        rec = await this.prisma.wasteLog.findUnique({ where: { id: objectId }, select: { storeId: true } });
        break;
      case 'WORK_ORDER':
        rec = await this.prisma.workOrder.findUnique({ where: { id: objectId }, select: { storeId: true } });
        break;
      default:
        throw new BadRequestException(`Attachments are not supported for "${objectType}".`);
    }
    if (!rec) throw new NotFoundException(`${objectType} ${objectId} not found.`);
    return rec.storeId;
  }

  validateFile(file: UploadedFileLike | undefined) {
    if (!file || !file.buffer?.length) throw new BadRequestException('A file is required (form field "file").');
    if (file.size > MAX_UPLOAD_BYTES) throw new BadRequestException('Files must be 10 MB or smaller.');
    const mime = (file.mimetype || '').toLowerCase();
    const isCsvByName = /\.csv$/i.test(file.originalname);
    if (!ALLOWED_MIME_TYPES.has(mime) && !isCsvByName) {
      throw new BadRequestException('Only PDF, image (JPG/PNG/WEBP/HEIC), CSV and Excel files are accepted.');
    }
  }

  async upload(user: any, objectType: string, objectId: string, file: UploadedFileLike) {
    if (user.primaryRole === Role.VIEWER) throw new ForbiddenException('Viewers cannot upload files.');
    this.validateFile(file);
    const storeId = await this.resolveStoreId(objectType, objectId);
    this.auth.assertStoreAccess(user, storeId);
    return this.store(user, objectType, objectId, storeId, file);
  }

  /** Save a file for an object whose access was already checked by the caller. */
  async store(user: any, objectType: string, objectId: string, storeId: string | null, file: UploadedFileLike) {
    const storageKey = await this.storage.save(file.buffer, file.originalname, objectType.toLowerCase());
    const created = await this.prisma.attachment.create({
      data: {
        objectType,
        objectId,
        storeId,
        fileName: file.originalname.slice(0, 200),
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.size,
        storageKey,
        uploadedById: user?.id || null,
      },
    });
    if (objectType === 'PAID_OUT') {
      await this.prisma.paidOut.update({ where: { id: objectId }, data: { receiptFileName: created.fileName } });
    } else if (objectType === 'EXPENSE_REQUEST') {
      await this.prisma.expenseRequest.update({ where: { id: objectId }, data: { receiptFileName: created.fileName } });
    }
    await this.audit.log({
      actorId: user?.id,
      actorEmail: user?.email,
      actorRole: user?.primaryRole,
      objectType,
      objectId,
      action: 'ATTACH_FILE',
      newValue: { attachmentId: created.id, fileName: created.fileName, sizeBytes: created.sizeBytes },
    });
    return this.toDto(created);
  }

  async list(user: any, objectType: string, objectId: string) {
    const storeId = await this.resolveStoreId(objectType, objectId);
    this.auth.assertStoreAccess(user, storeId);
    const rows = await this.prisma.attachment.findMany({
      where: { objectType, objectId },
      include: { uploadedBy: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  async getForDownload(user: any, id: string) {
    const att = await this.prisma.attachment.findUnique({ where: { id } });
    if (!att) throw new NotFoundException('Attachment not found.');
    if (att.storeId) this.auth.assertStoreAccess(user, att.storeId);
    const buffer = await this.storage.read(att.storageKey);
    return { attachment: att, buffer };
  }

  async remove(user: any, id: string) {
    const att = await this.prisma.attachment.findUnique({ where: { id } });
    if (!att) throw new NotFoundException('Attachment not found.');
    if (att.storeId) this.auth.assertStoreAccess(user, att.storeId);
    const leadership: Role[] = [Role.OWNER, Role.DIR_OPS, Role.ACCOUNTANT];
    if (att.uploadedById !== user.id && !leadership.includes(user.primaryRole)) {
      throw new ForbiddenException('Only the uploader, Accountant, Director or Owner can delete this file.');
    }
    await this.prisma.attachment.delete({ where: { id } });
    await this.storage.remove(att.storageKey);
    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.primaryRole,
      objectType: att.objectType,
      objectId: att.objectId,
      action: 'DELETE_ATTACHMENT',
      oldValue: { attachmentId: att.id, fileName: att.fileName },
    });
    return { deleted: true };
  }

  private toDto(a: any) {
    const { storageKey, ...rest } = a;
    return rest;
  }
}
