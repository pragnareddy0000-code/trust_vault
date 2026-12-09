import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, profiles, shares } from "@/db/schema";
import { ForbiddenError, NotFoundError } from "./errors";
import {
  hasRequiredLevel,
  type AccessLevel,
  type DocumentOperation,
} from "./policy";

export interface AuthorizationContext {
  level: AccessLevel;
  documentId: string;
  ownerId: string;
  mimeType: string;
  objectKey: string;
  originalFilename: string;
  title: string;
  sizeBytes: number;
}

/**
 * Single authoritative access-control check for every document operation.
 * Performs a live database read (no caching) so revokes and soft-deletes take
 * effect immediately. Deny by default.
 */
export async function authorize(
  userId: string,
  documentId: string
): Promise<{ level: AccessLevel; document: Omit<AuthorizationContext, "level"> | null }> {
  const rows = await db
    .select({
      docId: documents.id,
      ownerId: documents.ownerId,
      mimeType: documents.mimeType,
      objectKey: documents.objectKey,
      originalFilename: documents.originalFilename,
      title: documents.title,
      sizeBytes: documents.sizeBytes,
      deletedAt: documents.deletedAt,
      callerRole: profiles.role,
      sharePermission: shares.permission,
    })
    .from(documents)
    .leftJoin(profiles, eq(profiles.id, userId))
    .leftJoin(
      shares,
      and(
        eq(shares.documentId, documents.id),
        eq(shares.granteeId, userId),
        isNull(shares.revokedAt)
      )
    )
    .where(and(eq(documents.id, documentId), isNull(documents.deletedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return { level: "none", document: null };
  }

  let level: AccessLevel = "none";
  if (row.callerRole === "admin") {
    level = "admin";
  } else if (row.ownerId === userId) {
    level = "owner";
  } else if (row.sharePermission === "download") {
    level = "download";
  } else if (row.sharePermission === "view") {
    level = "view";
  }

  if (level === "none") {
    return { level: "none", document: null };
  }

  return {
    level,
    document: {
      documentId: row.docId,
      ownerId: row.ownerId,
      mimeType: row.mimeType,
      objectKey: row.objectKey,
      originalFilename: row.originalFilename,
      title: row.title,
      sizeBytes: row.sizeBytes,
    },
  };
}

/**
 * Enforces an operation against `authorize()`.
 * - `none` -> 404 NotFoundError (avoids leaking existence of private documents)
 * - lower than required level -> 403 ForbiddenError
 */
export async function requireDocumentAccess(
  userId: string,
  documentId: string,
  operation: DocumentOperation
): Promise<AuthorizationContext> {
  const result = await authorize(userId, documentId);

  if (result.level === "none" || !result.document) {
    throw new NotFoundError("Not found");
  }

  if (!hasRequiredLevel(result.level, operation)) {
    throw new ForbiddenError("Insufficient permission for this operation");
  }

  return {
    level: result.level,
    ...result.document,
  };
}

