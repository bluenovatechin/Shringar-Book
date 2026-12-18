import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type Tx = Prisma.TransactionClient;

/**
 * Records artist-level financial actions (invoices, payments, expenses) so
 * every change to money records is auditable (BR-021).
 */
export async function logFinancialAudit(
  entry: {
    artistId: string;
    actorUserId: string;
    entityType: "INVOICE" | "PAYMENT" | "EXPENSE" | "SUBSCRIPTION";
    entityId: string;
    action: string;
    summary: string;
    details?: Prisma.InputJsonValue;
  },
  tx?: Tx,
) {
  try {
    const client = tx ?? prisma;
    await client.financialAuditLog.create({
      data: {
        artistId: entry.artistId,
        actorUserId: entry.actorUserId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        summary: entry.summary.slice(0, 500),
        details: entry.details,
      },
    });
  } catch (err) {
    console.error("financial audit log failed (ignored):", err);
  }
}
