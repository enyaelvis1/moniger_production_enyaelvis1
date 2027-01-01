export type AdminSubscriptionBillingRecord = {
  amount: number;
  billingCycle: string;
  plan: string;
  provider: string;
  providerMode?: string | null;
  providerPlanCode?: string | null;
  providerSubscriptionId?: string | null;
  status: string;
};

export type LinkedPaystackSubscriptionRecord = {
  billingCycle: string;
  currency: string;
  plan: string;
  provider: string;
  providerMode?: string | null;
  providerSubscriptionId: string | null;
  status: string;
};

const isPaidPlan = (plan: string) => plan === "growth" || plan === "business";

const isPaidBillingCycle = (billingCycle: string) => billingCycle === "monthly" || billingCycle === "annual";

export const isEligiblePaystackSubscriptionForBilling = (row: AdminSubscriptionBillingRecord) =>
  row.status.toLowerCase() === "active" &&
  isPaidPlan(row.plan.toLowerCase()) &&
  isPaidBillingCycle(row.billingCycle.toLowerCase()) &&
  row.provider.toLowerCase() === "paystack" &&
  row.providerMode?.toLowerCase() === "live" &&
  Boolean(row.providerSubscriptionId?.trim()) &&
  Number.isFinite(row.amount) &&
  row.amount > 0;

export const getEligibleMonthlyRecurringRevenue = (row: AdminSubscriptionBillingRecord) => {
  if (!isEligiblePaystackSubscriptionForBilling(row)) return 0;
  return row.billingCycle.toLowerCase() === "annual" ? row.amount / 12 : row.amount;
};

export const needsPaystackCatalogPriceUpdate = (
  row: AdminSubscriptionBillingRecord,
  catalogAmount: number,
) =>
  isEligiblePaystackSubscriptionForBilling(row) &&
  Boolean(row.providerPlanCode?.trim()) &&
  Number.isFinite(catalogAmount) &&
  catalogAmount > 0 &&
  Math.round(row.amount * 100) !== Math.round(catalogAmount * 100);

export const areActivePaystackPlanSubscriptionsConsistent = (
  rows: LinkedPaystackSubscriptionRecord[],
  expected: { billingCycle: string; currency: string; plan: string },
) => {
  const activeRows = rows.filter((row) => row.status.toLowerCase() === "active");
  return activeRows.length > 0 && activeRows.every((row) =>
    row.plan.toLowerCase() === expected.plan.toLowerCase() &&
    row.billingCycle.toLowerCase() === expected.billingCycle.toLowerCase() &&
    row.currency.toUpperCase() === expected.currency.toUpperCase() &&
    row.provider.toLowerCase() === "paystack" &&
    row.providerMode?.toLowerCase() === "live" &&
    Boolean(row.providerSubscriptionId?.trim())
  );
};
