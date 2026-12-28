export const ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY = "moniger-admin-workspace-support:v1";

export type AdminWorkspaceSupportContext = {
  adminUserId: string;
  adminEmail: string;
  businessId: string;
  expiresAt: string;
  reason: string;
  sessionId: string;
  targetEmail: string;
  targetName: string;
  workspaceName: string;
};

export type AdminWorkspaceSupportClaims = {
  adminUserId: string;
  sessionId: string;
  targetUserId: string;
};

const isString = (value: unknown): value is string => typeof value === "string";

export const readAdminWorkspaceSupportContext = (
  storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.sessionStorage,
): AdminWorkspaceSupportContext | null => {
  if (!storage) return null;

  try {
    const raw = storage.getItem(ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (
      !isString(value.adminEmail) ||
      !isString(value.adminUserId) ||
      !isString(value.businessId) ||
      !isString(value.expiresAt) ||
      !isString(value.reason) ||
      !isString(value.sessionId) ||
      !isString(value.targetEmail) ||
      !isString(value.targetName) ||
      !isString(value.workspaceName) ||
      !Number.isFinite(Date.parse(value.expiresAt))
    ) {
      return null;
    }

    return {
      adminUserId: value.adminUserId,
      adminEmail: value.adminEmail,
      businessId: value.businessId,
      expiresAt: value.expiresAt,
      reason: value.reason,
      sessionId: value.sessionId,
      targetEmail: value.targetEmail,
      targetName: value.targetName,
      workspaceName: value.workspaceName,
    };
  } catch {
    return null;
  }
};

export const writeAdminWorkspaceSupportContext = (
  context: AdminWorkspaceSupportContext,
  storage: Pick<Storage, "setItem"> = window.sessionStorage,
) => storage.setItem(ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY, JSON.stringify(context));

export const clearAdminWorkspaceSupportContext = (
  storage: Pick<Storage, "removeItem"> = window.sessionStorage,
) => storage.removeItem(ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY);

const decodeJwtPayload = (accessToken: string): Record<string, unknown> | null => {
  try {
    const payloadSegment = accessToken.split(".")[1];
    if (!payloadSegment) return null;
    const normalized = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const payload = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return null;
  }
};

export const readAdminWorkspaceSupportClaims = (accessToken: string): AdminWorkspaceSupportClaims | null => {
  const claims = decodeJwtPayload(accessToken);
  const appMetadata = claims?.app_metadata;
  if (!appMetadata || typeof appMetadata !== "object" || Array.isArray(appMetadata)) return null;

  const metadata = appMetadata as Record<string, unknown>;
  const sessionId = metadata.moniger_admin_support_session_id;
  const adminUserId = metadata.moniger_admin_support_admin_id;
  const targetUserId = claims?.sub;
  if (!isString(sessionId) || !isString(adminUserId) || !isString(targetUserId)) return null;

  return { adminUserId, sessionId, targetUserId };
};

export const isAdminWorkspaceSupportToken = (accessToken: string | null | undefined) =>
  Boolean(accessToken && readAdminWorkspaceSupportClaims(accessToken));
