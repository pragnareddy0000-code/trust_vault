import { and, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { withTransaction } from "@/db/client";
import { shares } from "@/db/schema";
import { recordAudit, recordAuditEvent } from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { ForbiddenError, NotFoundError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { patchShareSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string; shareId: string }> };

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id, shareId } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);
    const parsedShareId = uuidSchema.parse(shareId);

    await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "change_permission"
    );

    const body = patchShareSchema.parse(await req.json());

    const updated = await withTransaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: shares.id,
          permission: shares.permission,
          granteeId: shares.granteeId,
        })
        .from(shares)
        .where(
          and(
            eq(shares.id, parsedShareId),
            eq(shares.documentId, parsedDocId!),
            isNull(shares.revokedAt)
          )
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Active share not found");
      }

      const [nextRow] = await tx
        .update(shares)
        .set({
          permission: body.permission,
          updatedAt: new Date(),
        })
        .where(eq(shares.id, parsedShareId))
        .returning({
          id: shares.id,
          documentId: shares.documentId,
          granteeId: shares.granteeId,
          permission: shares.permission,
          updatedAt: shares.updatedAt,
        });

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "share",
        documentId: parsedDocId!,
        shareId: parsedShareId,
        metadata: {
          change: true,
          granteeId: existing.granteeId,
          previousPermission: existing.permission,
          newPermission: body.permission,
        },
      });

      return nextRow;
    });

    return jsonOk({ share: updated });
  } catch (err) {
    if (err instanceof ForbiddenError && currentUser && parsedDocId) {
      await recordAuditEvent({
        actorId: currentUser.id,
        actorEmail: currentUser.email,
        action: "access_denied",
        documentId: parsedDocId,
        metadata: { operation: "change_permission", reason: err.code },
      }).catch(() => {});
    }
    return handleRouteError(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id, shareId } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);
    const parsedShareId = uuidSchema.parse(shareId);

    await requireDocumentAccess(currentUser.id, parsedDocId, "revoke");

    const revoked = await withTransaction(async (tx) => {
      const now = new Date();
      const [row] = await tx
        .update(shares)
        .set({
          revokedAt: now,
          revokedBy: currentUser!.id,
          updatedAt: now,
        })
        .where(
          and(
            eq(shares.id, parsedShareId),
            eq(shares.documentId, parsedDocId!),
            isNull(shares.revokedAt)
          )
        )
        .returning({
          id: shares.id,
          documentId: shares.documentId,
          granteeId: shares.granteeId,
          revokedAt: shares.revokedAt,
        });

      if (!row) {
        throw new NotFoundError("Active share not found");
      }

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "revoke",
        documentId: parsedDocId!,
        shareId: parsedShareId,
        metadata: {
          granteeId: row.granteeId,
        },
      });

      return row;
    });

    return jsonOk({ revoked: true, share: revoked });
  } catch (err) {
    if (err instanceof ForbiddenError && currentUser && parsedDocId) {
      await recordAuditEvent({
        actorId: currentUser.id,
        actorEmail: currentUser.email,
        action: "access_denied",
        documentId: parsedDocId,
        metadata: { operation: "revoke", reason: err.code },
      }).catch(() => {});
    }
    return handleRouteError(err);
  }
}

