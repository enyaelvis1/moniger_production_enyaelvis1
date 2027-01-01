import {
  createSubscriptionIntentPath,
  getDefaultSubscriptionBillingCycle,
  type SubscriptionPlan,
} from "@/lib/subscriptions";
import { getSafeInternalPath } from "@/lib/safe-navigation";

export const getEmailConfirmationRedirect = ({
  origin,
  plan,
  redirectTo,
}: {
  origin: string;
  plan: SubscriptionPlan;
  redirectTo: string;
}) => {
  try {
    const originUrl = new URL(origin);
    if (originUrl.protocol !== "https:" && originUrl.protocol !== "http:") {
      return new URL("/dashboard", "https://moniger.invalid").toString();
    }

    const candidateUrl = new URL(redirectTo, originUrl.origin);
    const safeRedirectPath = candidateUrl.origin === originUrl.origin
      ? getSafeInternalPath(`${candidateUrl.pathname}${candidateUrl.search}${candidateUrl.hash}`, "/dashboard")
      : "/dashboard";
    const redirectUrl = new URL(safeRedirectPath, originUrl.origin);
    redirectUrl.searchParams.set("email_confirmed", "1");

    if (plan !== "starter") {
      redirectUrl.searchParams.set("signup_plan", plan);
    } else {
      redirectUrl.searchParams.delete("signup_plan");
    }

    return redirectUrl.toString();
  } catch {
    try {
      const safeOrigin = new URL(origin);
      return new URL("/dashboard", safeOrigin.origin).toString();
    } catch {
      return "https://moniger.invalid/dashboard";
    }
  }
};

export const getRegistrationDestination = (nextPath: string | null, plan: SubscriptionPlan) => {
  const safeNextPath = getSafeInternalPath(nextPath, "");

  if (plan !== "starter") {
    if (safeNextPath.startsWith("/pricing")) {
      return safeNextPath;
    }

    return createSubscriptionIntentPath({
      billingCycle: getDefaultSubscriptionBillingCycle(plan),
      plan,
    });
  }

  return safeNextPath || "/dashboard";
};
