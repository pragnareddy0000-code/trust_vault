import type { NextRequest } from "next/server";
import { withTransaction } from "@/db/client";
import { recordAudit, recordAuditEvent } from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import {
  ForbiddenError,
  UnsupportedMediaTypeError,
} from "@/lib/authz/errors";
import { buildFileStreamHeaders } from "@/lib/http/headers";
import { handleRouteError } from "@/lib/http/respond";
import { getDocumentObjectStream } from "@/lib/storage/files";
import { isInlineSafeMimeType } from "@/lib/upload/types";
import { uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "view"
    );

    if (!isInlineSafeMimeType(access.mimeType)) {
      throw new UnsupportedMediaTypeError(
        "This file type is download-only and cannot be viewed inline"
      );
    }

    const { stream, contentLength } = await getDocumentObjectStream(
      access.objectKey
    );

    await withTransaction(async (tx) => {
      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "view",
        documentId: parsedDocId!,
        metadata: {
          permission: access.level,
          mimeType: access.mimeType,
        },
      });
    });

    const headers = buildFileStreamHeaders({
      disposition: "inline",
      filename: access.originalFilename,
      mimeType: access.mimeType,
      sizeBytes: contentLength ?? access.sizeBytes,
    });

    return new Response(stream, { status: 200, headers });
  } catch (err) {
    if (err instanceof ForbiddenError && currentUser && parsedDocId) {
      await recordAuditEvent({
        actorId: currentUser.id,
        actorEmail: currentUser.email,
        action: "access_denied",
        documentId: parsedDocId,
        metadata: { operation: "view", reason: err.code },
      }).catch(() => {});
    }
    return handleRouteError(err);
  }
}

