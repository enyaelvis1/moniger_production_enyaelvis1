const READ_ONLY_ADMIN_ACTIONS = new Set([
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
]);

export const isHighImpactAdminAction = (action: string) => !READ_ONLY_ADMIN_ACTIONS.has(action);
