export const ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY = "moniger-admin-workspace-support:v1";
export const ADMIN_WORKSPACE_SUPPORT_AUTH_STORAGE_KEY = "moniger-admin-workspace-support-auth-key:v1";
const WORKSPACE_SUPPORT_ENTRY_PATH = "/support/workspace-entry";

export type AdminWorkspaceSupportContext = {
  adminUserId: string;
  adminEmail: string;
  authSessionId?: string;
  businessId: string;
  expiresAt: string;
  reason: string;
  sessionId: string;
  targetUserId: string;
  targetEmail: string;
  targetName: string;
  workspaceName: string;
};

export type AdminWorkspaceSupportClaims = {
  authSessionId: string;
  targetUserId: string;
  legacyAdminUserId: string | null;
  legacySessionId: string | null;
  hasLegacySupportMarker: boolean;
};

export const getAdminWorkspaceSupportAuthStorageKey = (
  pathname: string = typeof window === "undefined" ? "" : window.location.pathname,
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window === "undefined" ? null : window.sessionStorage,
  createId: () => string = () => crypto.randomUUID(),
): string | null => {
  if (!storage) return null;

  const storedKey = storage.getItem(ADMIN_WORKSPACE_SUPPORT_AUTH_STORAGE_KEY);
  if (pathname !== WORKSPACE_SUPPORT_ENTRY_PATH && !storedKey) return null;
  if (storedKey) return storedKey;

  const supportStorageKey = `moniger-admin-workspace-support:${createId()}`;
  storage.setItem(ADMIN_WORKSPACE_SUPPORT_AUTH_STORAGE_KEY, supportStorageKey);
  return supportStorageKey;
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
      !isString(value.targetUserId) ||
      !isString(value.targetEmail) ||
      !isString(value.targetName) ||
      !isString(value.workspaceName) ||
      (value.authSessionId !== undefined && !isString(value.authSessionId)) ||
      !Number.isFinite(Date.parse(value.expiresAt))
    ) {
      return null;
    }

    return {
      adminUserId: value.adminUserId,
      adminEmail: value.adminEmail,
      ...(isString(value.authSessionId) ? { authSessionId: value.authSessionId } : {}),
      businessId: value.businessId,
      expiresAt: value.expiresAt,
      reason: value.reason,
      sessionId: value.sessionId,
      targetUserId: value.targetUserId,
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
  if (!claims) return null;
  const metadata = claims.app_metadata && typeof claims.app_metadata === "object" && !Array.isArray(claims.app_metadata)
    ? claims.app_metadata as Record<string, unknown>
    : {};
  const legacySessionId = metadata.moniger_admin_support_session_id;
  const legacyAdminUserId = metadata.moniger_admin_support_admin_id;
  const hasLegacySupportMarker = legacySessionId !== undefined || legacyAdminUserId !== undefined;
  const authSessionId = claims.session_id;
  const targetUserId = claims?.sub;
  if (!isString(authSessionId) || !isString(targetUserId)) return null;

  return {
    authSessionId,
    targetUserId,
    legacyAdminUserId: isString(legacyAdminUserId) ? legacyAdminUserId : null,
    legacySessionId: isString(legacySessionId) ? legacySessionId : null,
    hasLegacySupportMarker,
  };
};

export const isAdminWorkspaceSupportToken = (
  accessToken: string | null | undefined,
  context: AdminWorkspaceSupportContext | null = readAdminWorkspaceSupportContext(),
) => {
  if (!accessToken) return false;
  const claims = readAdminWorkspaceSupportClaims(accessToken);
  if (!claims) return false;
  if (claims.hasLegacySupportMarker) {
    // Legacy markers were account-wide and cannot prove which auth session got
    // them. Keep every such token fail-closed until the user signs in again
    // after the metadata cleanup migration.
    return true;
  }
  return Boolean(
    context?.authSessionId &&
    claims.targetUserId === context.targetUserId &&
    claims.authSessionId === context.authSessionId,
  );
};
