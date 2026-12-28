import { describe, expect, it } from "vitest";
import { isHighImpactAdminAction } from "../../supabase/functions/_shared/admin-action-risk.ts";

describe("admin-console action rate classes", () => {
  it.each([
    "overview",
    "businesses.list",
    "businesses.detail",
    "businesses.invoices",
    "support.workspace.snapshot",
    "users.list",
    "vendors.list",
    "subscriptions.list",
    "receivables.list",
    "payments.list",
    "testData.preview",
    "payouts.list",
    "content.list",
    "signupAlerts.list",
    "announcements.list",
    "support.lookup",
    "audit.list",
    "health.check",
    "settings.get",
  ])("keeps read-only action %s on the standard limit", (action) => {
    expect(isHighImpactAdminAction(action)).toBe(false);
  });

  it.each([
    "businesses.export",
    "businesses.action",
    "support.workspace.start",
    "support.workspace.end",
    "users.action",
    "subscriptions.update",
    "subscriptions.delete",
    "testData.mark",
    "receivables.export",
    "payments.export",
    "payments.reconcile",
    "banks.delete",
    "testData.delete",
    "testData.receivables.delete",
    "payouts.export",
    "content.save",
    "content.delete",
    "announcements.save",
    "announcements.delete",
    "announcements.duplicate",
    "support.quickAction",
    "settings.adminUser",
    "settings.platformConfig",
    "settings.dangerAction",
  ])("applies the tighter limit to high-impact action %s", (action) => {
    expect(isHighImpactAdminAction(action)).toBe(true);
  });

  it("treats unknown actions as high-impact by default", () => {
    expect(isHighImpactAdminAction("future.unclassified-action")).toBe(true);
  });
});
