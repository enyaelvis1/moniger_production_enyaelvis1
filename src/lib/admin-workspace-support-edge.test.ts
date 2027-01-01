import { describe, expect, it, vi } from "vitest";
import { readAdminWorkspaceSupportClaims, rejectAdminWorkspaceSupportRequest } from "../../supabase/functions/_shared/admin-workspace-support";

const encodeToken = (payload: Record<string, unknown>) => {
  const segment = btoa(JSON.stringify(payload)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `header.${segment}.signature`;
};

const createRequest = (payload: Record<string, unknown>, legacy = false) => {
  const appMetadata = legacy
    ? { moniger_admin_support_admin_id: "admin-id", moniger_admin_support_session_id: "support-id" }
    : {};
  const token = encodeToken({ app_metadata: appMetadata, session_id: "auth-session-id", sub: "target-id", ...payload });
  return new Request("https://moniger.test/functions", { headers: { Authorization: `Bearer ${token}` } });
};

const createAdminClient = ({ data = null, error = null }: { data?: { id: string } | null; error?: { message: string } | null } = {}) => {
  const filters = vi.fn();
  const builder = {
    eq: filters,
    limit: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
    select: vi.fn(),
  };
  builder.eq.mockReturnValue(builder);
  builder.limit.mockReturnValue(builder);
  builder.select.mockReturnValue(builder);
  const client = { from: vi.fn().mockReturnValue(builder) };
  return { builder, client };
};

describe("admin workspace support edge guard", () => {
  it("extracts standard auth session and target ids without treating every session as support", () => {
    const request = createRequest({});
    const claims = readAdminWorkspaceSupportClaims(request.headers.get("Authorization"));

    expect(claims).toEqual({
      authSessionId: "auth-session-id",
      targetUserId: "target-id",
      legacySessionId: null,
      legacyAdminUserId: null,
      hasLegacySupportMarker: false,
    });
  });

  it("allows a regular session when no support-session binding exists", async () => {
    const { builder, client } = createAdminClient();

    await expect(rejectAdminWorkspaceSupportRequest(createRequest({}), client as never, {})).resolves.toBeNull();
    expect(builder.eq).toHaveBeenCalledWith("target_user_id", "target-id");
    expect(builder.eq).toHaveBeenCalledWith("auth_session_id", "auth-session-id");
  });

  it("rejects a session mapped to an audited read-only support record", async () => {
    const { client } = createAdminClient({ data: { id: "support-id" } });

    const response = await rejectAdminWorkspaceSupportRequest(createRequest({}), client as never, {});
    expect(response?.status).toBe(403);
  });

  it("continues to reject legacy support tokens during the compatibility window", async () => {
    const { builder, client } = createAdminClient({ data: { id: "support-id" } });

    const response = await rejectAdminWorkspaceSupportRequest(createRequest({}, true), client as never, {});
    expect(response?.status).toBe(403);
    expect(builder.eq).toHaveBeenCalledWith("id", "support-id");
    expect(builder.eq).toHaveBeenCalledWith("admin_user_id", "admin-id");
  });

  it("fails closed if it cannot verify whether a session is support-bound", async () => {
    const { client } = createAdminClient({ error: { message: "database unavailable" } });

    const response = await rejectAdminWorkspaceSupportRequest(createRequest({}), client as never, {});
    expect(response?.status).toBe(503);
  });
});
