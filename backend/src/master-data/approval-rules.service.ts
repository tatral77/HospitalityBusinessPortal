import { BadRequestException, Injectable } from '@nestjs/common';
import { ApprovalLevel } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export const APPROVAL_OBJECT_TYPES = ['PAID_OUT', 'EXPENSE_REQUEST'] as const;
export type ApprovalObjectType = (typeof APPROVAL_OBJECT_TYPES)[number];

/** SRS FR-1.11 defaults: GM up to $100, Director up to $1,000, Owner above. */
export const DEFAULT_APPROVAL_LIMITS: Record<ApprovalLevel, number | null> = {
  GM: 100,
  DIR_OPS: 1000,
  OWNER: null,
};

const LEVEL_ORDER: ApprovalLevel[] = [ApprovalLevel.GM, ApprovalLevel.DIR_OPS, ApprovalLevel.OWNER];

@Injectable()
export class ApprovalRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async ensureDefaults() {
    for (const objectType of APPROVAL_OBJECT_TYPES) {
      for (const level of LEVEL_ORDER) {
        await this.prisma.approvalRule.upsert({
          where: { objectType_level: { objectType, level } },
          update: {},
          create: { objectType, level, maxAmount: DEFAULT_APPROVAL_LIMITS[level], active: true },
        });
      }
    }
  }

  async list() {
    await this.ensureDefaults();
    const rules = await this.prisma.approvalRule.findMany();
    return rules.sort(
      (a, b) =>
        a.objectType.localeCompare(b.objectType) || LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level),
    );
  }

  /** Map of level -> max amount (Infinity when unlimited) for an object type. */
  async limits(objectType: ApprovalObjectType): Promise<Record<ApprovalLevel, number>> {
    const rules = await this.prisma.approvalRule.findMany({ where: { objectType } });
    const out = {} as Record<ApprovalLevel, number>;
    for (const level of LEVEL_ORDER) {
      const rule = rules.find((r) => r.level === level);
      const max = rule ? (rule.active ? rule.maxAmount : 0) : DEFAULT_APPROVAL_LIMITS[level];
      out[level] = max === null || max === undefined ? Number.POSITIVE_INFINITY : max;
    }
    out.OWNER = Number.POSITIVE_INFINITY; // the Owner can always approve
    return out;
  }

  /** Lowest level whose limit covers the amount. */
  async levelFor(objectType: ApprovalObjectType, amount: number): Promise<ApprovalLevel> {
    const limits = await this.limits(objectType);
    for (const level of LEVEL_ORDER) {
      if (amount <= limits[level]) return level;
    }
    return ApprovalLevel.OWNER;
  }

  async update(
    actor: any,
    rules: { objectType: string; level: ApprovalLevel; maxAmount: number | null; active?: boolean }[],
  ) {
    for (const r of rules) {
      if (!APPROVAL_OBJECT_TYPES.includes(r.objectType as ApprovalObjectType)) {
        throw new BadRequestException(`Unknown approval object type ${r.objectType}.`);
      }
      if (!LEVEL_ORDER.includes(r.level)) throw new BadRequestException(`Unknown level ${r.level}.`);
      if (r.level === ApprovalLevel.OWNER && r.maxAmount !== null) {
        throw new BadRequestException('The Owner level has no upper limit.');
      }
      if (r.maxAmount !== null && (isNaN(Number(r.maxAmount)) || Number(r.maxAmount) < 0)) {
        throw new BadRequestException('Limits must be zero or a positive amount.');
      }
    }
    // GM limit must not exceed the Director limit for the same object type.
    for (const objectType of APPROVAL_OBJECT_TYPES) {
      const current = await this.limits(objectType);
      const gm = rules.find((r) => r.objectType === objectType && r.level === ApprovalLevel.GM);
      const dir = rules.find((r) => r.objectType === objectType && r.level === ApprovalLevel.DIR_OPS);
      const gmMax = gm ? (gm.maxAmount ?? Number.POSITIVE_INFINITY) : current.GM;
      const dirMax = dir ? (dir.maxAmount ?? Number.POSITIVE_INFINITY) : current.DIR_OPS;
      if (gmMax > dirMax) {
        throw new BadRequestException(`${objectType}: the GM limit cannot be higher than the Director limit.`);
      }
    }

    const before = await this.list();
    for (const r of rules) {
      await this.prisma.approvalRule.upsert({
        where: { objectType_level: { objectType: r.objectType, level: r.level } },
        update: {
          maxAmount: r.maxAmount === null ? null : Math.round(Number(r.maxAmount) * 100) / 100,
          active: r.active ?? true,
          updatedBy: actor.email,
        },
        create: {
          objectType: r.objectType,
          level: r.level,
          maxAmount: r.maxAmount === null ? null : Math.round(Number(r.maxAmount) * 100) / 100,
          active: r.active ?? true,
          updatedBy: actor.email,
        },
      });
    }
    const after = await this.list();
    await this.audit.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.primaryRole,
      objectType: 'APPROVAL_RULE',
      objectId: 'ALL',
      action: 'UPDATE_APPROVAL_RULES',
      oldValue: before,
      newValue: after,
    });
    return after;
  }
}
