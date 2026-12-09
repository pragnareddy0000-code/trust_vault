import { desc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { auditLog } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { ForbiddenError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { paginationQuerySchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    await requireDocumentAccess(currentUser.id, parsedDocId, "read_audit");

    const { limit, offset } = paginationQuerySchema.parse({
      limit: req.nextUrl.searchParams.get("limit") ?? undefined,
      offset: req.nextUrl.searchParams.get("offset") ?? undefined,
    });

    const entries = await db
      .select({
        seq: auditLog.seq,
        id: auditLog.id,
        actorId: auditLog.actorId,
        actorEmail: auditLog.actorEmail,
        action: auditLog.action,
        documentId: auditLog.documentId,
        shareId: auditLog.shareId,
        metadata: auditLog.metadata,
        prevHash: auditLog.prevHash,
        entryHash: auditLog.entryHash,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .where(eq(auditLog.documentId, parsedDocId))
      .orderBy(desc(auditLog.seq))
      .limit(limit)
      .offset(offset);

    return jsonOk({ entries, limit, offset });
  } catch (err) {
    if (err instanceof ForbiddenError && currentUser && parsedDocId) {
      await recordAuditEvent({
        actorId: currentUser.id,
        actorEmail: currentUser.email,
        action: "access_denied",
        documentId: parsedDocId,
        metadata: { operation: "read_audit", reason: err.code },
      }).catch(() => {});
    }
    return handleRouteError(err);
  }
}

