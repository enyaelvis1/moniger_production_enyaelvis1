import type { Session } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentDeviceSnapshot: vi.fn(),
  getSessionIdFromAccessToken: vi.fn(),
  isAdminWorkspaceSupportToken: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/admin-workspace-support", () => ({
  isAdminWorkspaceSupportToken: mocks.isAdminWorkspaceSupportToken,
}));

vi.mock("@/lib/device", () => ({
  getCurrentDeviceSnapshot: mocks.getCurrentDeviceSnapshot,
}));

vi.mock("@/lib/mfa-recovery", () => ({
  getSessionIdFromAccessToken: mocks.getSessionIdFromAccessToken,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mocks.rpc },
}));

import { syncCurrentAccountSessionInventory } from "@/hooks/use-account-session-inventory";

const session = {
  access_token: "test-access-token",
  expires_at: 1_800_000_000,
  user: { app_metadata: { provider: "email" } },
} as Session;

const sync = () =>
  syncCurrentAccountSessionInventory({
    currentAal: "aal1",
    currentAuthMethods: [],
    isRecoveryBypassActive: false,
    session,
  });

describe("account session inventory sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentDeviceSnapshot.mockReturnValue({
      browser: "Test browser",
      label: "Test device",
      os: "Test OS",
      platform: "web",
    });
    mocks.getSessionIdFromAccessToken.mockReturnValue("session-123");
    mocks.isAdminWorkspaceSupportToken.mockReturnValue(false);
    mocks.rpc.mockResolvedValue({ error: null });
  });

  it("skips the inventory write for a read-only admin workspace support session", async () => {
    mocks.isAdminWorkspaceSupportToken.mockReturnValue(true);

    await expect(sync()).resolves.toBeUndefined();

    expect(mocks.getSessionIdFromAccessToken).not.toHaveBeenCalled();
    expect(mocks.getCurrentDeviceSnapshot).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("records a regular authenticated account session", async () => {
    await sync();

    expect(mocks.rpc).toHaveBeenCalledWith("upsert_account_session_inventory", {
      p_aal: "aal1",
      p_auth_methods: [],
      p_browser: "Test browser",
      p_device_label: "Test device",
      p_expires_at: new Date(1_800_000_000 * 1000).toISOString(),
      p_os: "Test OS",
      p_platform: "web",
      p_provider: "email",
      p_recovery_bypass_active: false,
      p_session_id: "session-123",
    });
  });
});
