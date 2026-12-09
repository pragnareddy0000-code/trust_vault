import { and, desc, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, withTransaction } from "@/db/client";
import { profiles, shares } from "@/db/schema";
import { recordAudit, recordAuditEvent } from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnprocessableEntityError,
} from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { createShareSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    await requireDocumentAccess(currentUser.id, parsedDocId, "share");

    const includeRevoked =
      req.nextUrl.searchParams.get("includeRevoked") === "true";

    const rows = await db
      .select({
        id: shares.id,
        documentId: shares.documentId,
        granteeId: shares.granteeId,
        granteeEmail: profiles.email,
        granteeName: profiles.name,
        permission: shares.permission,
        createdAt: shares.createdAt,
        updatedAt: shares.updatedAt,
        revokedAt: shares.revokedAt,
      })
      .from(shares)
      .innerJoin(profiles, eq(shares.granteeId, profiles.id))
      .where(
        includeRevoked
          ? eq(shares.documentId, parsedDocId)
          : and(eq(shares.documentId, parsedDocId), isNull(shares.revokedAt))
      )
      .orderBy(desc(shares.createdAt));

    return jsonOk({ shares: rows });
  } catch (err) {
    if (err instanceof ForbiddenError && currentUser && parsedDocId) {
      await recordAuditEvent({
        actorId: currentUser.id,
        actorEmail: currentUser.email,
        action: "access_denied",
        documentId: parsedDocId,
        metadata: { operation: "list_shares", reason: err.code },
      }).catch(() => {});
    }
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "share"
    );

    const rawBody = await req.json();
    const body = createShareSchema.parse(rawBody);
    const targetEmail = body.email.toLowerCase();

    const [grantee] = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        name: profiles.name,
      })
      .from(profiles)
      .where(eq(profiles.email, targetEmail))
      .limit(1);

    if (!grantee) {
      throw new UnprocessableEntityError(
        "No registered user found with that email address"
      );
    }

    if (grantee.id === access.ownerId) {
      throw new BadRequestError("Cannot share a document with its owner");
    }

    const created = await withTransaction(async (tx) => {
      const existingActive = await tx
        .select({ id: shares.id })
        .from(shares)
        .where(
          and(
            eq(shares.documentId, parsedDocId!),
            eq(shares.granteeId, grantee.id),
            isNull(shares.revokedAt)
          )
        )
        .limit(1);

      if (existingActive.length > 0) {
        throw new ConflictError(
          "An active share already exists for this user"
        );
      }

      const [shareRow] = await tx
        .insert(shares)
        .values({
          documentId: parsedDocId!,
          granteeId: grantee.id,
          permission: body.permission,
          grantedBy: currentUser!.id,
        })
        .returning({
          id: shares.id,
          documentId: shares.documentId,
          granteeId: shares.granteeId,
          permission: shares.permission,
          createdAt: shares.createdAt,
        });

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "share",
        documentId: parsedDocId!,
        shareId: shareRow.id,
        metadata: {
          granteeId: grantee.id,
          granteeEmail: grantee.email,
          permission: body.permission,
        },
      });

      return {
        ...shareRow,
        granteeEmail: grantee.email,
        granteeName: grantee.name,
      };
    });

    return jsonOk({ share: created }, 201);
  } catch (err) {
    if (err instanceof ForbiddenError && currentUser && parsedDocId) {
      await recordAuditEvent({
        actorId: currentUser.id,
        actorEmail: currentUser.email,
        action: "access_denied",
        documentId: parsedDocId,
        metadata: { operation: "share", reason: err.code },
      }).catch(() => {});
    }
    return handleRouteError(err);
  }
}

