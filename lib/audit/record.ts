import { db, extractDbErrorDetails, type DbTransaction } from "@/db/client";
import { auditLog } from "@/db/schema";
import type { AuditAction } from "./actions";

export interface AuditEntryInput {
  actorId: string | null;
  actorEmail?: string | null;
  action: AuditAction;
  documentId?: string | null;
  shareId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Writes a single hash-chained audit entry inside the caller's transaction so
 * the domain mutation and its audit record commit atomically.
 * The BEFORE INSERT DB trigger computes prev_hash and entry_hash under an advisory lock.
 */
export async function recordAudit(
  tx: DbTransaction,
  entry: AuditEntryInput
): Promise<void> {
  try {
    await tx.insert(auditLog).values({
      actorId: entry.actorId,
      actorEmail: entry.actorEmail ?? null,
      action: entry.action,
      documentId: entry.documentId ?? null,
      shareId: entry.shareId ?? null,
      metadata: entry.metadata ?? {},
    });
  } catch (err) {
    const pgErr = extractDbErrorDetails(err);
    console.error("[TrustVault] recordAudit failed:", pgErr ?? err);
    throw err;
  }
}

/**
 * Best-effort audit writer for standalone events (e.g., login, login_failed, access_denied).
 */
export async function recordAuditEvent(entry: AuditEntryInput): Promise<void> {
  await db.insert(auditLog).values({
    actorId: entry.actorId,
    actorEmail: entry.actorEmail ?? null,
    action: entry.action,
    documentId: entry.documentId ?? null,
    shareId: entry.shareId ?? null,
    metadata: entry.metadata ?? {},
  });
}

