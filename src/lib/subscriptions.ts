export type SubscriptionPlan = "starter" | "growth" | "business";
export type SubscriptionBillingCycle = "monthly" | "annual" | "free" | "manual";

export type WorkspaceSubscriptionRecord = {
  amount: number;
  billingCycle: SubscriptionBillingCycle;
  businessId: string;
  businessName: string;
  nextRenewalAt: string | null;
  plan: SubscriptionPlan;
  provider: string;
  reference: string | null;
  status: string;
};

export type PublicWorkspaceSubscriptionConfirmation = {
  billingCycle: SubscriptionBillingCycle;
  plan: SubscriptionPlan;
  reference: string;
  status: "completed" | "failed" | "initialized";
};

export type WorkspaceSubscriptionActionResult =
  | {
    kind: "activated";
    ok: true;
    subscription: WorkspaceSubscriptionRecord;
  }
  | {
    authorizationUrl: string;
    kind: "checkout";
    ok: true;
    reference: string;
  }
  | {
    kind: "verified";
    ok: true;
    subscription: WorkspaceSubscriptionRecord;
  }
  | {
    confirmation: PublicWorkspaceSubscriptionConfirmation;
    kind: "public_status";
    ok: true;
  };

export type SubscriptionCatalogEntry = {
  amount: number;
  defaultBillingCycle: SubscriptionBillingCycle;
  description: string;
  features: string[];
  priceLabel: string;
};

export type SubscriptionCatalog = Record<SubscriptionPlan, SubscriptionCatalogEntry>;

const subscriptionPlans = new Set<SubscriptionPlan>(["starter", "growth", "business"]);
const subscriptionBillingCycles = new Set<SubscriptionBillingCycle>(["monthly", "annual", "free", "manual"]);

export const defaultSubscriptionCatalog: SubscriptionCatalog = {
  business: {
    amount: 8000,
    defaultBillingCycle: "monthly",
    description: "Advanced finance operations for teams that need scale, permissions, and guided rollout.",
    features: [
      "Everything in Growth",
      "Unlimited team members",
      "Advanced permissions",
      "Dedicated onboarding",
    ],
    priceLabel: "NGN 8,000/mo",
  },
  growth: {
    amount: 5000,
    defaultBillingCycle: "monthly",
    description: "Full finance operations for growing teams, with bills, reporting, collaboration, and spreadsheet tools.",
    features: [
      "Unlimited invoices, customers, and vendors",
      "Bills and vendor workflows",
      "Reports and audit trail",
      "CSV import/export",
      "Up to 5 team members",
    ],
    priceLabel: "NGN 5,000/mo",
  },
  starter: {
    amount: 0,
    defaultBillingCycle: "free",
    description: "Core invoicing and payment tracking for small businesses getting started with a cleaner operating system.",
    features: [
      "Up to 10 invoices/month",
      "Up to 3 customers",
      "Up to 3 vendors",
      "Basic payment tracking",
      "Workspace funding",
      "Route invoice payments to your bank account",
      "Email support",
    ],
    priceLabel: "Free",
  },
};

export const subscriptionCatalog = defaultSubscriptionCatalog;

export const isSubscriptionPlan = (value: string | null | undefined): value is SubscriptionPlan =>
  Boolean(value && subscriptionPlans.has(value as SubscriptionPlan));

export const isSubscriptionBillingCycle = (
  value: string | null | undefined,
): value is SubscriptionBillingCycle => Boolean(value && subscriptionBillingCycles.has(value as SubscriptionBillingCycle));

export const getDefaultSubscriptionBillingCycle = (plan: SubscriptionPlan): SubscriptionBillingCycle =>
  subscriptionCatalog[plan]?.defaultBillingCycle ?? "monthly";

const normalizeSubscriptionCatalogEntry = (
  entry: Partial<SubscriptionCatalogEntry> | null | undefined,
  fallback: SubscriptionCatalogEntry,
): SubscriptionCatalogEntry => ({
  amount: typeof entry?.amount === "number" && Number.isFinite(entry.amount) && entry.amount >= 0 ? entry.amount : fallback.amount,
  defaultBillingCycle:
    entry?.defaultBillingCycle && isSubscriptionBillingCycle(entry.defaultBillingCycle)
      ? entry.defaultBillingCycle
      : fallback.defaultBillingCycle,
  description:
    typeof entry?.description === "string" && entry.description.trim().length > 0
      ? entry.description
      : fallback.description,
  features: Array.isArray(entry?.features)
    ? entry.features.filter((feature): feature is string => typeof feature === "string" && feature.trim().length > 0)
    : fallback.features,
  priceLabel: typeof entry?.priceLabel === "string" && entry.priceLabel.trim().length > 0 ? entry.priceLabel : fallback.priceLabel,
});

export const mergeSubscriptionCatalog = (value: unknown): SubscriptionCatalog => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return defaultSubscriptionCatalog;
  }

  const catalogValue = value as Partial<Record<SubscriptionPlan, Partial<SubscriptionCatalogEntry>>>;

  return {
    business: normalizeSubscriptionCatalogEntry(catalogValue.business, defaultSubscriptionCatalog.business),
    growth: normalizeSubscriptionCatalogEntry(catalogValue.growth, defaultSubscriptionCatalog.growth),
    starter: normalizeSubscriptionCatalogEntry(catalogValue.starter, defaultSubscriptionCatalog.starter),
  };
};

export const isPaidSubscriptionSelection = ({
  billingCycle,
  plan,
}: {
  billingCycle: SubscriptionBillingCycle;
  plan: SubscriptionPlan;
}) => plan !== "starter" && billingCycle !== "free" && billingCycle !== "manual";

export const createSubscriptionIntentPath = ({
  basePath = "/pricing",
  billingCycle,
  plan,
}: {
  basePath?: string;
  billingCycle: SubscriptionBillingCycle;
  plan: SubscriptionPlan;
}) => {
  const params = new URLSearchParams({
    billingCycle,
    subscribe: plan,
  });

  return `${basePath}?${params.toString()}`;
};

export const createSubscriptionConfirmationPath = ({
  basePath = "/pricing/confirmed",
  reference,
}: {
  basePath?: string;
  reference?: string | null;
} = {}) => {
  if (!reference) {
    return basePath;
  }

  const params = new URLSearchParams({
    reference,
  });

  return `${basePath}?${params.toString()}`;
};
