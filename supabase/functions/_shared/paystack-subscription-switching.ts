export type ManagedSubscriptionBillingCycle = "annual" | "free" | "manual" | "monthly";
export type ManagedSubscriptionPlan = "business" | "growth" | "starter";

export type ManagedSubscriptionSwitchKind =
  | "billing_cycle_change"
  | "current"
  | "downgrade"
  | "new_checkout"
  | "repricing"
  | "upgrade";

const planRank: Record<ManagedSubscriptionPlan, number> = {
  business: 2,
  growth: 1,
  starter: 0,
};

export const getManagedSubscriptionSwitchKind = ({
  currentBillingCycle,
  currentAmount,
  currentPlan,
  nextAmount,
  nextBillingCycle,
  nextPlan,
}: {
  currentBillingCycle: ManagedSubscriptionBillingCycle | null;
  currentAmount?: number | null;
  currentPlan: ManagedSubscriptionPlan | null;
  nextAmount?: number | null;
  nextBillingCycle: ManagedSubscriptionBillingCycle;
  nextPlan: ManagedSubscriptionPlan;
}): ManagedSubscriptionSwitchKind => {
  if (!currentPlan || !currentBillingCycle) {
    return "new_checkout";
  }

  if (currentPlan === nextPlan && currentBillingCycle === nextBillingCycle) {
    if (currentAmount != null && nextAmount != null && currentAmount !== nextAmount) {
      return "repricing";
    }

    return "current";
  }

  if (currentPlan === nextPlan) {
    return "billing_cycle_change";
  }

  return planRank[nextPlan] > planRank[currentPlan] ? "upgrade" : "downgrade";
};
