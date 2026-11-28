import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth } from "date-fns";
import type { Json, Tables } from "@/integrations/supabase/types";
import { liveOperationsQueryOptions, operationsQueryOptions } from "@/lib/query";
import { getRoutedInvoiceSubaccountShare } from "@/lib/routed-invoice-proceeds";
import { supabase } from "@/lib/supabase";

type PaymentRow = Pick<Tables<"payments">, "amount" | "currency" | "id" | "metadata" | "paid_on" | "payment_reference">;

export type RoutedInvoiceProceedsPayment = {
  grossAmount: number;
  currency: string;
  id: string;
  paidOn: string;
  reference: string;
  routedAmount: number;
};

export type RoutedInvoiceProceeds = {
  paymentsThisMonth: RoutedInvoiceProceedsPayment[];
  totalsByCurrency: Array<{ amount: number; currency: string }>;
};

const routedInvoiceProceedsQueryKey = (businessId: string) => ["routed-invoice-proceeds", businessId] as const;
const PAYMENT_PAGE_SIZE = 500;

const fetchRoutedInvoiceProceeds = async (businessId: string): Promise<RoutedInvoiceProceeds> => {
  const firstDayOfMonth = format(startOfMonth(new Date()), "yyyy-MM-dd");
  const rows: PaymentRow[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from("payments")
      .select("id, amount, currency, metadata, paid_on, payment_reference")
      .eq("business_id", businessId)
      .eq("payment_type", "receivable")
      .eq("status", "completed")
      .gte("paid_on", firstDayOfMonth)
      .order("paid_on", { ascending: false })
      .range(offset, offset + PAYMENT_PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    const page = (data ?? []) as PaymentRow[];
    rows.push(...page);
    if (page.length < PAYMENT_PAGE_SIZE) {
      break;
    }
    offset += PAYMENT_PAGE_SIZE;
  }

  const paymentsThisMonth = rows.flatMap((payment) => {
    const subaccountShare = getRoutedInvoiceSubaccountShare(payment.metadata as Json);
    if (!subaccountShare) {
      return [];
    }

    return [{
      grossAmount: Number(payment.amount ?? 0),
      currency: payment.currency,
      id: payment.id,
      paidOn: payment.paid_on,
      reference: payment.payment_reference,
      routedAmount: subaccountShare.amountKobo / 100,
    }];
  });

  const totals = paymentsThisMonth.reduce<Record<string, number>>((sumByCurrency, payment) => {
    sumByCurrency[payment.currency] = (sumByCurrency[payment.currency] ?? 0) + payment.routedAmount;
    return sumByCurrency;
  }, {});

  return {
    paymentsThisMonth,
    totalsByCurrency: Object.entries(totals)
      .map(([currency, amount]) => ({ amount, currency }))
      .sort((left, right) => left.currency.localeCompare(right.currency)),
  };
};

export const useRoutedInvoiceProceeds = (businessId?: string) =>
  useQuery({
    queryKey: businessId ? routedInvoiceProceedsQueryKey(businessId) : ["routed-invoice-proceeds", "missing-business"],
    queryFn: () => fetchRoutedInvoiceProceeds(businessId!),
    enabled: Boolean(businessId),
    ...operationsQueryOptions,
    ...liveOperationsQueryOptions,
  });
