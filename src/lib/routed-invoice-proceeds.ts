import type { Json } from "@/integrations/supabase/types";

export type RoutedInvoiceSubaccountShare = {
  amountKobo: number;
  subaccountCode: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const readPath = (value: unknown, path: string[]) => {
  let current = value;

  for (const key of path) {
    if (!isRecord(current)) {
      return null;
    }
    current = current[key];
  }

  return current;
};

const readNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};

export const getRoutedInvoiceSubaccountShare = (metadata: Json): RoutedInvoiceSubaccountShare | null => {
  if (!isRecord(metadata) || metadata.source !== "paystack_public_link") {
    return null;
  }

  const subaccountCode = readPath(metadata, ["marketplace_routing", "provider_subaccount_code"]);
  const providerStatus = readPath(metadata, ["marketplace_routing", "settlement", "provider_status"]);
  if (typeof subaccountCode !== "string" || providerStatus !== "success") {
    return null;
  }

  const directShare = readNumber(
    readPath(metadata, ["marketplace_routing", "settlement", "fees_split", "subaccount"]),
  );
  if (directShare !== null && directShare >= 0) {
    return { amountKobo: directShare, subaccountCode };
  }

  const subaccountShares = readPath(metadata, [
    "marketplace_routing",
    "settlement",
    "split",
    "shares",
    "subaccounts",
  ]);
  if (!Array.isArray(subaccountShares)) {
    return null;
  }

  const matchingShare = subaccountShares.find(
    (share) => isRecord(share) && share.subaccount_code === subaccountCode,
  );
  if (!isRecord(matchingShare)) {
    return null;
  }

  const amountKobo = readNumber(matchingShare.amount);
  return amountKobo !== null && amountKobo >= 0 ? { amountKobo, subaccountCode } : null;
};
