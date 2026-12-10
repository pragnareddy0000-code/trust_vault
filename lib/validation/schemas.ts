import { z } from "zod";

export const uuidSchema = z.string().uuid("Invalid UUID");

export const documentScopeSchema = z.enum(["owned", "shared"]).default("owned");

export const sharePermissionSchema = z.enum(["view", "view_once", "download"]);

export const createShareSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(320),
  permission: sharePermissionSchema,
  expiresAt: z.unknown().optional(),
});

export const patchShareSchema = z
  .object({
    permission: sharePermissionSchema.optional(),
    expiresAt: z.unknown().optional(),
  })
  .refine(
    (data) => data.permission !== undefined || data.expiresAt !== undefined,
    { message: "Provide permission or expiresAt to update" }
  );

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const auditFilterQuerySchema = paginationQuerySchema.extend({
  action: z
    .enum([
      "login",
      "login_failed",
      "upload",
      "view",
      "download",
      "share",
      "revoke",
      "delete",
      "access_denied",
    ])
    .optional(),
  documentId: z.string().uuid().optional(),
});

export const realtimeRequestSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .optional()
  .default({ limit: 50 });

export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() || "document";
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").trim();
  return cleaned.slice(0, 180) || "document";
}

