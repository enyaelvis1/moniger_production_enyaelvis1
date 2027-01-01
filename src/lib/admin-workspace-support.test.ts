import { describe, expect, it } from "vitest";
import {
  ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY,
  ADMIN_WORKSPACE_SUPPORT_AUTH_STORAGE_KEY,
  clearAdminWorkspaceSupportContext,
  getAdminWorkspaceSupportAuthStorageKey,
  isAdminWorkspaceSupportToken,
  readAdminWorkspaceSupportClaims,
  readAdminWorkspaceSupportContext,
  writeAdminWorkspaceSupportContext,
  type AdminWorkspaceSupportContext,
} from "@/lib/admin-workspace-support";

const createStorage = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => { values.delete(key); },
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
};

const encodeToken = (payload: Record<string, unknown>) => {
  const segment = btoa(JSON.stringify(payload)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `header.${segment}.signature`;
};

const supportContext: AdminWorkspaceSupportContext = {
  adminUserId: "admin-id",
  adminEmail: "admin@moniger.test",
  authSessionId: "auth-session-id",
  businessId: "business-id",
  expiresAt: "2027-01-01T00:20:00.000Z",
  reason: "Investigate the workspace access issue",
  sessionId: "support-session-id",
  targetUserId: "target-user-id",
  targetEmail: "owner@example.com",
  targetName: "Workspace Owner",
  workspaceName: "Test Workspace",
};

describe("admin workspace support context", () => {
  it("round-trips the non-secret session context and clears it on exit", () => {
    const storage = createStorage();
    storage.setItem(ADMIN_WORKSPACE_SUPPORT_AUTH_STORAGE_KEY, "moniger-admin-workspace-support:isolated-tab");
    writeAdminWorkspaceSupportContext(supportContext, storage);
    expect(storage.getItem(ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY)).toContain("support-session-id");
    expect(readAdminWorkspaceSupportContext(storage)).toEqual(supportContext);
    clearAdminWorkspaceSupportContext(storage);
    expect(readAdminWorkspaceSupportContext(storage)).toBeNull();
    expect(storage.getItem(ADMIN_WORKSPACE_SUPPORT_AUTH_STORAGE_KEY)).toBe("moniger-admin-workspace-support:isolated-tab");
  });

  it("rejects malformed or expired support context", () => {
    const storage = createStorage();
    storage.setItem(ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY, JSON.stringify({ ...supportContext, expiresAt: "invalid" }));
    expect(readAdminWorkspaceSupportContext(storage)).toBeNull();
  });
});

describe("admin workspace support auth isolation", () => {
  it("creates a per-tab auth storage key on the support entry and reuses it after redirect", () => {
    const storage = createStorage();
    const createId = () => "isolated-tab-id";

    const supportKey = getAdminWorkspaceSupportAuthStorageKey("/support/workspace-entry", storage, createId);

    expect(supportKey).toBe("moniger-admin-workspace-support:isolated-tab-id");
    expect(getAdminWorkspaceSupportAuthStorageKey("/dashboard", storage, createId)).toBe(supportKey);
  });

  it("keeps ordinary tabs on the default Supabase auth channel", () => {
    expect(getAdminWorkspaceSupportAuthStorageKey("/admin/users", createStorage(), () => "unused")).toBeNull();
  });

  it("creates different auth channels for separate support tabs", () => {
    const firstStorage = createStorage();
    const secondStorage = createStorage();

    const firstKey = getAdminWorkspaceSupportAuthStorageKey("/support/workspace-entry", firstStorage, () => "first");
    const secondKey = getAdminWorkspaceSupportAuthStorageKey("/support/workspace-entry", secondStorage, () => "second");

    expect(firstKey).not.toBe(secondKey);
  });
});

describe("admin workspace support token claims", () => {
  it("matches a support token to its per-session context", () => {
    const token = encodeToken({
      session_id: "auth-session-id",
      sub: "target-user-id",
    });
    expect(readAdminWorkspaceSupportClaims(token)).toEqual({
      authSessionId: "auth-session-id",
      targetUserId: "target-user-id",
      legacyAdminUserId: null,
      legacySessionId: null,
      hasLegacySupportMarker: false,
    });
    expect(isAdminWorkspaceSupportToken(token, supportContext)).toBe(true);
    expect(isAdminWorkspaceSupportToken(token, { ...supportContext, authSessionId: "different-session" })).toBe(false);
  });

  it("does not classify a normal account session as support without its tab context", () => {
    const token = encodeToken({ session_id: "regular-session-id", sub: "target-user-id" });
    expect(isAdminWorkspaceSupportToken(token, null)).toBe(false);
    expect(isAdminWorkspaceSupportToken(token, supportContext)).toBe(false);
  });

  it("fails closed for previously issued account-wide legacy markers", () => {
    const token = encodeToken({
      app_metadata: {
        moniger_admin_support_admin_id: "admin-id",
        moniger_admin_support_session_id: "support-session-id",
      },
      session_id: "legacy-auth-session-id",
      sub: "target-user-id",
    });
    expect(isAdminWorkspaceSupportToken(token, supportContext)).toBe(true);
    expect(isAdminWorkspaceSupportToken(token, { ...supportContext, sessionId: "other-support-session" })).toBe(true);
    expect(isAdminWorkspaceSupportToken(token, null)).toBe(true);
  });
});
