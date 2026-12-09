export type AccessLevel = "none" | "view" | "download" | "owner" | "admin";

export type DocumentOperation =
  | "read_metadata"
  | "view"
  | "download"
  | "share"
  | "revoke"
  | "change_permission"
  | "delete"
  | "read_audit";

const LEVEL_RANK: Record<AccessLevel, number> = {
  none: 0,
  view: 1,
  download: 2,
  owner: 3,
  admin: 4,
};

const REQUIRED_LEVEL: Record<DocumentOperation, AccessLevel> = {
  read_metadata: "view",
  view: "view",
  download: "download",
  share: "owner",
  revoke: "owner",
  change_permission: "owner",
  delete: "owner",
  read_audit: "owner",
};

export function hasRequiredLevel(
  actual: AccessLevel,
  operation: DocumentOperation
): boolean {
  const needed = REQUIRED_LEVEL[operation];
  return LEVEL_RANK[actual] >= LEVEL_RANK[needed];
}

