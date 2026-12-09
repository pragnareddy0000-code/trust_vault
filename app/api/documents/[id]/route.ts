import { and, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, withTransaction } from "@/db/client";
import { documents, profiles, shares } from "@/db/schema";
import { recordAudit, recordAuditEvent } from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { ForbiddenError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { deleteDocumentObject } from "@/lib/storage/files";
import { uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const documentId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      user.id,
      documentId,
      "read_metadata"
    );

    const [docRow] = await db
      .select({
        id: documents.id,
        title: documents.title,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        sizeBytes: documents.sizeBytes,
        sha256: documents.sha256,
        ownerId: documents.ownerId,
        ownerEmail: profiles.email,
        ownerName: profiles.name,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .innerJoin(profiles, eq(documents.ownerId, profiles.id))
      .where(and(eq(documents.id, documentId), isNull(documents.deletedAt)))
      .limit(1);

    return jsonOk({
      document: docRow,
      permission: access.level,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "delete"
    );

    const now = new Date();
    await withTransaction(async (tx) => {
      await tx
        .update(documents)
        .set({
          deletedAt: now,
          deletedBy: currentUser!.id,
        })
        .where(
          and(eq(documents.id, parsedDocId!), isNull(documents.deletedAt))
        );

      await tx
        .update(shares)
        .set({
          revokedAt: now,
          revokedBy: currentUser!.id,
          updatedAt: now,
        })
        .where(
          and(eq(shares.documentId, parsedDocId!), isNull(shares.revokedAt))
        );

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "delete",
        documentId: parsedDocId!,
        metadata: {
          title: access.title,
          originalFilename: access.originalFilename,
        },
      });
    });

    await deleteDocumentObject(access.objectKey).catch((err) => {
      console.error("[TrustVault] Failed to delete S3 object after DB commit:", err);
    });

    return jsonOk({ deleted: true, id: parsedDocId });
  } catch (err) {
    if (err instanceof ForbiddenError && currentUser && parsedDocId) {
      await recordAuditEvent({
        actorId: currentUser.id,
        actorEmail: currentUser.email,
        action: "access_denied",
        documentId: parsedDocId,
        metadata: { operation: "delete", reason: err.code },
      }).catch(() => {});
    }
    return handleRouteError(err);
  }
}

