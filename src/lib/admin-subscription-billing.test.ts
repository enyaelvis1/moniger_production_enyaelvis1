import { describe, expect, it } from "vitest";
import {
  areActivePaystackPlanSubscriptionsConsistent,
  getEligibleMonthlyRecurringRevenue,
  isEligiblePaystackSubscriptionForBilling,
  needsPaystackCatalogPriceUpdate,
  type AdminSubscriptionBillingRecord,
} from "../../supabase/functions/_shared/admin-subscription-billing.ts";

const activeGrowth = (overrides: Partial<AdminSubscriptionBillingRecord> = {}): AdminSubscriptionBillingRecord => ({
  amount: 5000,
  billingCycle: "monthly",
  plan: "growth",
  provider: "paystack",
  providerMode: "live",
  providerPlanCode: "PLN_growth",
  providerSubscriptionId: "SUB_growth",
  status: "active",
  ...overrides,
});

describe("admin subscription billing reconciliation", () => {
  it("does not count a Starter row with a stale non-zero amount as recurring revenue", () => {
    expect(getEligibleMonthlyRecurringRevenue(activeGrowth({
      amount: 89000,
      billingCycle: "monthly",
      plan: "starter",
      providerSubscriptionId: null,
    }))).toBe(0);
  });

  it("counts active, linked Growth and Business subscriptions at their actual cycle value", () => {
    expect(getEligibleMonthlyRecurringRevenue(activeGrowth())).toBe(5000);
    expect(getEligibleMonthlyRecurringRevenue(activeGrowth({
      amount: 96000,
      billingCycle: "annual",
      plan: "business",
    }))).toBe(8000);
  });

  it.each([
    ["missing provider subscription ID", { providerSubscriptionId: null }],
    ["non-Paystack provider", { provider: "manual" }],
    ["test-mode subscription", { providerMode: "test" }],
    ["subscription with unverified provider mode", { providerMode: null }],
    ["cancelled subscription", { status: "cancelled" }],
    ["expired subscription", { status: "expired" }],
    ["past-due subscription", { status: "past_due" }],
    ["paused subscription", { status: "paused" }],
    ["trial subscription", { status: "trial" }],
    ["unknown subscription state", { status: "unknown" }],
    ["free billing cycle", { billingCycle: "free" }],
    ["manual billing cycle", { billingCycle: "manual" }],
    ["zero amount", { amount: 0 }],
    ["invalid amount", { amount: Number.NaN }],
  ] as const)("excludes %s from recurring revenue", (_label, overrides) => {
    expect(getEligibleMonthlyRecurringRevenue(activeGrowth(overrides))).toBe(0);
  });

  it("requires a linked active paid subscription and a real price difference before showing repricing", () => {
    const eligible = activeGrowth({ amount: 29000 });
    expect(isEligiblePaystackSubscriptionForBilling(eligible)).toBe(true);
    expect(needsPaystackCatalogPriceUpdate(eligible, 5000)).toBe(true);
    expect(needsPaystackCatalogPriceUpdate(activeGrowth(), 5000)).toBe(false);
    expect(needsPaystackCatalogPriceUpdate(activeGrowth({ plan: "starter", amount: 89000 }), 0)).toBe(false);
    expect(needsPaystackCatalogPriceUpdate(activeGrowth({ providerSubscriptionId: null, amount: 29000 }), 5000)).toBe(false);
    expect(needsPaystackCatalogPriceUpdate(activeGrowth({ providerPlanCode: null, amount: 29000 }), 5000)).toBe(false);
    expect(needsPaystackCatalogPriceUpdate(eligible, 0)).toBe(false);
  });

  it("requires complete and consistent active rows before applying a shared Paystack plan price", () => {
    const expected = { billingCycle: "monthly", currency: "NGN", plan: "growth" };
    const linkedRows = [
      {
        billingCycle: "monthly",
        currency: "NGN",
        plan: "growth",
        provider: "paystack",
        providerMode: "live",
        providerSubscriptionId: "SUB_growth_1",
        status: "active",
      },
      {
        billingCycle: "monthly",
        currency: "NGN",
        plan: "growth",
        provider: "paystack",
        providerMode: "live",
        providerSubscriptionId: null,
        status: "cancelled",
      },
    ];

    expect(areActivePaystackPlanSubscriptionsConsistent(linkedRows, expected)).toBe(true);
    expect(areActivePaystackPlanSubscriptionsConsistent([], expected)).toBe(false);
    expect(areActivePaystackPlanSubscriptionsConsistent([
      { ...linkedRows[0], providerSubscriptionId: null },
    ], expected)).toBe(false);
    expect(areActivePaystackPlanSubscriptionsConsistent([
      { ...linkedRows[0], plan: "business" },
    ], expected)).toBe(false);
  });
});
