import { describe, expect, it } from "vitest";
import {
  ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY,
  clearAdminWorkspaceSupportContext,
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
  businessId: "business-id",
  expiresAt: "2027-01-01T00:20:00.000Z",
  reason: "Investigate the workspace access issue",
  sessionId: "support-session-id",
  targetEmail: "owner@example.com",
  targetName: "Workspace Owner",
  workspaceName: "Test Workspace",
};

describe("admin workspace support context", () => {
  it("round-trips the non-secret session context and clears it on exit", () => {
    const storage = createStorage();
    writeAdminWorkspaceSupportContext(supportContext, storage);
    expect(storage.getItem(ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY)).toContain("support-session-id");
    expect(readAdminWorkspaceSupportContext(storage)).toEqual(supportContext);
    clearAdminWorkspaceSupportContext(storage);
    expect(readAdminWorkspaceSupportContext(storage)).toBeNull();
  });

  it("rejects malformed or expired support context", () => {
    const storage = createStorage();
    storage.setItem(ADMIN_WORKSPACE_SUPPORT_STORAGE_KEY, JSON.stringify({ ...supportContext, expiresAt: "invalid" }));
    expect(readAdminWorkspaceSupportContext(storage)).toBeNull();
  });
});

describe("admin workspace support token claims", () => {
  it("reads the signed support identifiers and recognizes the token marker", () => {
    const token = encodeToken({
      app_metadata: {
        moniger_admin_support_admin_id: "admin-id",
        moniger_admin_support_session_id: "support-session-id",
      },
      sub: "target-user-id",
    });
    expect(readAdminWorkspaceSupportClaims(token)).toEqual({
      adminUserId: "admin-id",
      sessionId: "support-session-id",
      targetUserId: "target-user-id",
    });
    expect(isAdminWorkspaceSupportToken(token)).toBe(true);
  });

  it("rejects tokens without a complete support claim set", () => {
    const token = encodeToken({ app_metadata: { moniger_admin_support_session_id: "support-session-id" }, sub: "target-user-id" });
    expect(readAdminWorkspaceSupportClaims(token)).toBeNull();
    expect(isAdminWorkspaceSupportToken(token)).toBe(false);
  });
});
