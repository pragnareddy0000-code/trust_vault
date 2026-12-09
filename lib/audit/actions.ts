export const AUDIT_ACTIONS = [
  "login",
  "login_failed",
  "upload",
  "view",
  "download",
  "share",
  "revoke",
  "delete",
  "access_denied",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

