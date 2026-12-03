import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { logger } from "./logger";

export type AuditInput = {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  ip?: string | null;
};

const clean = (v: unknown) =>
  v === undefined ? undefined : (logger.redact(JSON.parse(JSON.stringify(v))) as Prisma.InputJsonValue);

export async function audit(input: AuditInput, tx: Tx = prisma) {
  await tx.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      before: clean(input.before),
      after: clean(input.after),
      reason: input.reason ?? null,
      ip: input.ip ?? null,
    },
  });
}
