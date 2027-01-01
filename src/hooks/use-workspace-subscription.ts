import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSupabaseSession } from "@/hooks/use-supabase-session";
import { useSettingsData } from "@/hooks/use-settings-data";
import { financeQueryOptions } from "@/lib/query";
import { supabase } from "@/lib/supabase";

export type WorkspaceSubscription = {
  amount: number;
  billingCycle: "annual" | "free" | "manual" | "monthly";
  businessId: string;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  currency: string;
  nextRenewalAt: string | null;
  lastPaymentReference: string | null;
  plan: "business" | "growth" | "starter";
  provider: string;
  providerSubscriptionId: string | null;
  status: "active" | "cancelled" | "expired" | "past_due" | "paused" | "trial";
  trialEndsAt: string | null;
  trialStartedAt: string | null;
  updatedAt: string;
};

export type WorkspaceTestPlanAccess = {
  expiresAt: string;
  plan: "business" | "growth";
};

export type WorkspaceSubscriptionEntitlements = {
  canAccessStarterFeatures: boolean;
  canAccessPaidFeatures: boolean;
  hasConfirmedPaidSubscription: boolean;
  hasTestPlanAccess: boolean;
  isActive: boolean;
  isCancelled: boolean;
  isExpired: boolean;
  isGracePeriod: boolean;
  isPaidPlan: boolean;
  testAccessExpiresAt: string | null;
  testAccessPlan: WorkspaceTestPlanAccess["plan"] | null;
};

const fetchWorkspaceSubscription = async (businessId: string): Promise<WorkspaceSubscription | null> => {
  const { data, error } = await supabase
    .from("business_subscriptions")
    .select("amount, billing_cycle, business_id, cancel_at_period_end, cancelled_at, currency, last_payment_reference, next_renewal_at, plan, provider, provider_subscription_id, status, trial_ends_at, trial_started_at, updated_at")
    .eq("business_id", businessId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    amount: Number(data.amount ?? 0),
    billingCycle: data.billing_cycle as WorkspaceSubscription["billingCycle"],
    businessId: data.business_id,
    cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
    cancelledAt: data.cancelled_at,
    currency: data.currency ?? "NGN",
    lastPaymentReference: data.last_payment_reference,
    nextRenewalAt: data.next_renewal_at,
    plan: data.plan as WorkspaceSubscription["plan"],
    provider: data.provider ?? "manual",
    providerSubscriptionId: data.provider_subscription_id,
    status: data.status as WorkspaceSubscription["status"],
    trialEndsAt: data.trial_ends_at,
    trialStartedAt: data.trial_started_at,
    updatedAt: data.updated_at,
  };
};

const fetchWorkspaceTestPlanAccess = async (businessId: string): Promise<WorkspaceTestPlanAccess | null> => {
  const { data, error } = await supabase.rpc("get_workspace_test_plan_access", { p_business_id: businessId });

  if (error) {
    throw error;
  }

  const access = data?.[0];
  return access
    ? { expiresAt: access.expires_at, plan: access.plan as WorkspaceTestPlanAccess["plan"] }
    : null;
};

export const getWorkspaceSubscriptionEntitlements = (
  subscription: WorkspaceSubscription | null,
  now = Date.now(),
  testPlanAccess: WorkspaceTestPlanAccess | null = null,
): WorkspaceSubscriptionEntitlements => {
  const isPaidPlan = Boolean(subscription && subscription.plan !== "starter");
  const hasTestPlanAccess = Boolean(testPlanAccess && new Date(testPlanAccess.expiresAt).getTime() > now);
  const hasConfirmedPaidSubscription = Boolean(
    subscription &&
    subscription.provider === "paystack" &&
    subscription.providerSubscriptionId &&
    ["active", "trial"].includes(subscription.status),
  );
  const renewalHasPassed = Boolean(
    isPaidPlan &&
    subscription?.nextRenewalAt &&
    ["active", "trial"].includes(subscription.status) &&
    new Date(subscription.nextRenewalAt).getTime() <= now,
  );
  const isActive = Boolean(
    subscription &&
    ["active", "trial"].includes(subscription.status) &&
    !renewalHasPassed &&
    (!isPaidPlan || hasConfirmedPaidSubscription),
  );
  const isGracePeriod = Boolean(subscription && subscription.status === "past_due");
  const isCancelled = Boolean(subscription && subscription.status === "cancelled");
  const isExpired = Boolean(subscription && (subscription.status === "expired" || renewalHasPassed));

  return {
    canAccessPaidFeatures: isActive && ((isPaidPlan && !isCancelled) || hasTestPlanAccess),
    canAccessStarterFeatures: true,
    hasConfirmedPaidSubscription,
    hasTestPlanAccess,
    isActive,
    isCancelled,
    isExpired,
    isGracePeriod,
    isPaidPlan,
    testAccessExpiresAt: hasTestPlanAccess ? testPlanAccess?.expiresAt ?? null : null,
    testAccessPlan: hasTestPlanAccess ? testPlanAccess?.plan ?? null : null,
  };
};

export const useWorkspaceSubscription = () => {
  const [now, setNow] = useState(() => Date.now());
  const { session } = useSupabaseSession();
  const settingsQuery = useSettingsData(session?.user.id);
  const { data: settings } = settingsQuery;
  const businessId = settings?.business?.id ?? null;

  const query = useQuery({
    ...financeQueryOptions,
    enabled: Boolean(businessId) && !settingsQuery.isPending && !settingsQuery.isError,
    queryFn: () => fetchWorkspaceSubscription(businessId as string),
    queryKey: ["workspace-subscription", businessId],
    staleTime: 60_000,
  });
  const testPlanAccessQuery = useQuery({
    ...financeQueryOptions,
    enabled: Boolean(businessId) && !settingsQuery.isPending && !settingsQuery.isError,
    queryFn: () => fetchWorkspaceTestPlanAccess(businessId as string),
    queryKey: ["workspace-test-plan-access", businessId, session?.user.id],
    staleTime: 30_000,
  });
  const refetchSubscription = query.refetch;
  const refetchTestPlanAccess = testPlanAccessQuery.refetch;
  const testPlanAccess = testPlanAccessQuery.data ?? null;

  useEffect(() => {
    const renewalAt = query.data?.nextRenewalAt;
    if (!renewalAt) return;

    const remainingMs = new Date(renewalAt).getTime() - Date.now();
    if (remainingMs <= 0) {
      setNow(Date.now());
      void refetchSubscription();
      return;
    }

    const timer = window.setTimeout(() => {
      setNow(Date.now());
      void refetchSubscription();
    }, remainingMs + 100);
    return () => window.clearTimeout(timer);
  }, [query.data?.nextRenewalAt, refetchSubscription]);

  useEffect(() => {
    if (!testPlanAccess) return;

    const remainingMs = new Date(testPlanAccess.expiresAt).getTime() - Date.now();
    if (remainingMs <= 0) {
      void refetchTestPlanAccess();
      return;
    }

    const timer = window.setTimeout(() => void refetchTestPlanAccess(), remainingMs + 100);
    return () => window.clearTimeout(timer);
  }, [refetchTestPlanAccess, testPlanAccess]);

  const entitlements = getWorkspaceSubscriptionEntitlements(query.data, now, testPlanAccess);

  return {
    ...query,
    entitlements,
    workspaceLoading: settingsQuery.isPending,
    workspaceError: settingsQuery.error,
    subscriptionLoading: Boolean(businessId) && query.isPending,
    subscriptionError: query.error,
    isResolved: Boolean(businessId) && !query.isPending && !query.isError && !testPlanAccessQuery.isPending,
    isLoading: settingsQuery.isPending || (Boolean(businessId) && (query.isPending || testPlanAccessQuery.isPending)),
    subscription: query.data,
    testPlanAccess,
    refetchWorkspace: settingsQuery.refetch,
  };
};
