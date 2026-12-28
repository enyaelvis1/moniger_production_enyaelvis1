import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { enforceEdgeRateLimit, enforceRequestBodyLimit, isJsonRecord, logSafeEdgeError } from "../_shared/edge-rate-limit.ts";
import { isHighImpactAdminAction } from "../_shared/admin-action-risk.ts";
import { buildPasswordResetEmail } from "../_shared/auth-reset-email.ts";
import { buildGlobalDataDeletionBulkConfirmation, canManageGlobalDataDeletion, globalDataDeletionConfirmation, selectNonSuperAdminUserIds } from "../_shared/global-data-deletion-policy.ts";
import { buildBulkTestDataConfirmation, canManageTestData, isMarkedTestData, isSafeToDeletePayment, isSafeToDeletePayout, validateTestDataDeletionBatch } from "../_shared/test-data-policy.ts";

type AdminConsoleAction =
  | "overview"
  | "businesses.list"
  | "businesses.detail"
  | "businesses.invoices"
  | "businesses.export"
  | "businesses.action"
  | "users.list"
  | "users.action"
  | "support.workspace.start"
  | "support.workspace.snapshot"
  | "support.workspace.end"
  | "vendors.list"
  | "subscriptions.list"
  | "subscriptions.update"
  | "subscriptions.apply_catalog_price"
  | "subscriptions.delete"
  | "payments.list"
  | "payments.export"
  | "payments.reconcile"
  | "receivables.list"
  | "receivables.export"
  | "banks.delete"
  | "testData.preview"
  | "testData.delete"
  | "testData.mark"
  | "testData.receivables.delete"
  | "payouts.list"
  | "payouts.export"
  | "content.list"
  | "content.save"
  | "content.delete"
  | "signupAlerts.list"
  | "announcements.list"
  | "announcements.save"
  | "announcements.delete"
  | "announcements.duplicate"
  | "support.lookup"
  | "support.quickAction"
  | "audit.list"
  | "health.check"
  | "settings.get"
  | "settings.adminUser"
  | "settings.platformConfig"
  | "settings.dangerAction";

type AdminConsoleRequest = {
  action: AdminConsoleAction;
  payload?: Record<string, unknown>;
};

type AuthUserRecord = {
  app_metadata?: Record<string, unknown>;
  created_at?: string;
  email?: string | null;
  id: string;
  last_sign_in_at?: string | null;
  user_metadata?: Record<string, unknown>;
};

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    },
  });

const normalizeSearch = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "");
const asString = (value: unknown) => (typeof value === "string" ? value : "");
const asNullableString = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const asNumber = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0));
const asNullableNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};
const asRecord = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {});
const readJwtClaims = (authorization: string) => {
  try {
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    const payloadSegment = token.split(".")[1];
    if (!payloadSegment) return null;
    const normalized = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    return asRecord(JSON.parse(atob(padded)));
  } catch {
    return null;
  }
};
const isClearlyTestAuthUser = (authUser: AuthUserRecord) => {
  const userMetadata = asRecord(authUser.user_metadata ?? {});
  const appMetadata = asRecord(authUser.app_metadata ?? {});
  const email = asString(authUser.email).toLowerCase();
  const name = asString(userMetadata.name).toLowerCase();

  return userMetadata.is_test_user === true ||
    userMetadata.test_user === true ||
    [asString(userMetadata.environment), asString(appMetadata.environment)].some((value) => ["test", "qa", "sandbox"].includes(value.toLowerCase())) ||
    email.endsWith("@moniger.test") ||
    email.endsWith("@example.com") ||
    email.includes("playwright") ||
    email.includes("debug") ||
    email.includes("test-user") ||
    name.includes("playwright") ||
    name.includes("debug");
};
const isPaystackTestEnvironment = () => Deno.env.get("PAYSTACK_SECRET_KEY")?.trim().startsWith("sk_test_") === true;
const markInferredPaystackTestData = (row: Record<string, unknown>) => {
  if (isMarkedTestData(row) || !isPaystackTestEnvironment() || asString(row.gateway).toLowerCase() !== "paystack") {
    return row;
  }

  return {
    ...row,
    is_test_data: true,
    metadata: {
      ...asRecord(row.metadata),
      environment: "test",
      inferred_test_data: true,
    },
  };
};
const todayDate = () => new Date().toISOString().slice(0, 10);
const monthStamp = (value: string | null | undefined) => (value ? value.slice(0, 7) : "");
const toDateOnly = (...values: Array<string | null | undefined>) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.slice(0, 10);
    }
  }

  return todayDate();
};

const toResponseMs = (startedAt: number) => Math.max(0, Math.round(performance.now() - startedAt));

const buildMarketplaceRoutingSummary = (metadataValue: unknown) => {
  const metadata = asRecord(metadataValue);
  const routing = asRecord(metadata.marketplace_routing);

  if (Object.keys(routing).length === 0) {
    return null;
  }

  const settlement = asRecord(routing.settlement);

  return {
    enabled: typeof routing.enabled === "boolean" ? routing.enabled : true,
    mode: asNullableString(routing.mode),
    payoutAccountId: asNullableString(routing.payout_account_id),
    providerSplitCode: asNullableString(routing.provider_split_code),
    providerSubaccountCode: asNullableString(routing.provider_subaccount_code),
    splitConfigId: asNullableString(routing.split_config_id),
    transactionChargeKobo: asNullableNumber(routing.transaction_charge_kobo),
    settlement: Object.keys(settlement).length === 0
      ? null
      : {
        amountKobo: asNullableNumber(settlement.amount_kobo),
        currency: asNullableString(settlement.currency),
        feesKobo: asNullableNumber(settlement.fees_kobo),
        gatewayResponse: asNullableString(settlement.gateway_response),
        paidAt: asNullableString(settlement.paid_at),
        providerReference: asNullableString(settlement.provider_reference),
        providerStatus: asNullableString(settlement.provider_status),
        transactionDate: asNullableString(settlement.transaction_date),
        verifiedAt: asNullableString(settlement.verified_at),
      },
  };
};

const buildPaymentReconciliationSummary = ({
  bill,
  invoice,
  payment,
}: {
  bill: Record<string, unknown> | null;
  invoice: Record<string, unknown> | null;
  payment: Record<string, unknown>;
}) => {
  const metadata = asRecord(payment.metadata);
  const lastCheck = asRecord(metadata.admin_reconciliation);
  const paymentStatus = asString(payment.status);
  const source = invoice ? "invoice" : bill ? "bill" : null;
  const linkedDocumentNumber = invoice
    ? asNullableString(invoice.invoice_number)
    : bill
      ? asNullableString(bill.bill_number)
      : null;
  const linkedDueDate = invoice
    ? asNullableString(invoice.due_date)
    : bill
      ? asNullableString(bill.due_date)
      : null;
  const linkedStatus = invoice
    ? asString(invoice.status)
    : bill
      ? asString(bill.status)
      : null;

  if (!source) {
    return {
      canReconcile: paymentStatus === "pending" || paymentStatus === "scheduled",
      expectedStatus: null,
      lastCheckedAt: asNullableString(lastCheck.checked_at),
      linkedDocumentNumber: null,
      linkedDueDate: null,
      needsAttention: paymentStatus === "pending" || paymentStatus === "scheduled",
      sourceStatus: null,
      sourceType: null,
      summary:
        paymentStatus === "pending" || paymentStatus === "scheduled"
          ? "No linked invoice or bill was found, so this payment cannot be auto-resolved yet."
          : "No linked invoice or bill is attached to this payment.",
      tone: paymentStatus === "pending" || paymentStatus === "scheduled" ? "warning" : "neutral",
    };
  }

  if (source === "invoice") {
    if (linkedStatus === "paid") {
      return {
        canReconcile: paymentStatus !== "completed",
        expectedStatus: paymentStatus === "completed" ? null : "completed",
        lastCheckedAt: asNullableString(lastCheck.checked_at),
        linkedDocumentNumber,
        linkedDueDate,
        needsAttention: paymentStatus !== "completed",
        sourceStatus: linkedStatus,
        sourceType: source,
        summary:
          paymentStatus === "completed"
            ? "Invoice and payment are both marked paid."
            : "Invoice is already marked paid, but this payment record has not been completed yet.",
        tone: paymentStatus === "completed" ? "success" : "warning",
      };
    }

    if (linkedStatus === "cancelled") {
      return {
        canReconcile: paymentStatus !== "failed",
        expectedStatus: paymentStatus === "failed" ? null : "failed",
        lastCheckedAt: asNullableString(lastCheck.checked_at),
        linkedDocumentNumber,
        linkedDueDate,
        needsAttention: paymentStatus !== "failed",
        sourceStatus: linkedStatus,
        sourceType: source,
        summary:
          paymentStatus === "failed"
            ? "Invoice and payment are both closed out."
            : "Invoice was cancelled, so this payment should no longer remain open.",
        tone: paymentStatus === "failed" ? "neutral" : "warning",
      };
    }

    if (linkedStatus === "overdue") {
      return {
        canReconcile: true,
        expectedStatus: null,
        lastCheckedAt: asNullableString(lastCheck.checked_at),
        linkedDocumentNumber,
        linkedDueDate,
        needsAttention: true,
        sourceStatus: linkedStatus,
        sourceType: source,
        summary: "Invoice is overdue and still unpaid. Pending here means the receivable is still open, not that it has settled.",
        tone: "warning",
      };
    }

    return {
      canReconcile: true,
      expectedStatus: paymentStatus === "pending" ? null : "pending",
      lastCheckedAt: asNullableString(lastCheck.checked_at),
      linkedDocumentNumber,
      linkedDueDate,
      needsAttention: paymentStatus !== "pending",
      sourceStatus: linkedStatus,
      sourceType: source,
      summary:
        linkedStatus === "sent"
          ? "Invoice has been sent and is still awaiting customer payment."
          : "Invoice is still open and awaiting payment activity.",
      tone: paymentStatus === "pending" ? "info" : "warning",
    };
  }

  if (linkedStatus === "paid") {
    return {
      canReconcile: paymentStatus !== "completed",
      expectedStatus: paymentStatus === "completed" ? null : "completed",
      lastCheckedAt: asNullableString(lastCheck.checked_at),
      linkedDocumentNumber,
      linkedDueDate,
      needsAttention: paymentStatus !== "completed",
      sourceStatus: linkedStatus,
      sourceType: source,
      summary:
        paymentStatus === "completed"
          ? "Bill and payment are both marked paid."
          : "Bill is already marked paid, but this payable payment has not been completed yet.",
      tone: paymentStatus === "completed" ? "success" : "warning",
    };
  }

  if (linkedStatus === "scheduled") {
    return {
      canReconcile: paymentStatus !== "scheduled",
      expectedStatus: paymentStatus === "scheduled" ? null : "scheduled",
      lastCheckedAt: asNullableString(lastCheck.checked_at),
      linkedDocumentNumber,
      linkedDueDate,
      needsAttention: paymentStatus !== "scheduled",
      sourceStatus: linkedStatus,
      sourceType: source,
      summary:
        paymentStatus === "scheduled"
          ? "Bill and payment are both scheduled."
          : "Bill is scheduled, so this payment should still be in the scheduled state.",
      tone: paymentStatus === "scheduled" ? "info" : "warning",
    };
  }

  if (linkedStatus === "overdue") {
    return {
      canReconcile: true,
      expectedStatus: paymentStatus === "pending" ? null : "pending",
      lastCheckedAt: asNullableString(lastCheck.checked_at),
      linkedDocumentNumber,
      linkedDueDate,
      needsAttention: true,
      sourceStatus: linkedStatus,
      sourceType: source,
      summary: "Bill is past due and still unpaid. Pending here means Moniger has not recorded a completed settlement yet.",
      tone: "warning",
    };
  }

  return {
    canReconcile: true,
    expectedStatus: paymentStatus === "pending" ? null : "pending",
    lastCheckedAt: asNullableString(lastCheck.checked_at),
    linkedDocumentNumber,
    linkedDueDate,
    needsAttention: true,
    sourceStatus: linkedStatus,
    sourceType: source,
    summary: "The linked bill returned to an open state while the payment record still exists. Review and reconcile it before reporting on this payment.",
    tone: "warning",
  };
};

const loadLinkedPaymentContext = async (
  adminClient: ReturnType<typeof createClient>,
  payments: Array<Record<string, unknown>>,
) => {
  const invoiceIds = Array.from(
    new Set(
      payments
        .map((payment) => asNullableString(payment.invoice_id))
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const billIds = Array.from(
    new Set(
      payments
        .map((payment) => asNullableString(payment.bill_id))
        .filter((value): value is string => Boolean(value)),
    ),
  );

  const [invoicesResponse, billsResponse] = await Promise.all([
    invoiceIds.length > 0
      ? adminClient.from("invoices").select("id, invoice_number, status, due_date, paid_at, issue_date").in("id", invoiceIds)
      : Promise.resolve({ data: [], error: null }),
    billIds.length > 0
      ? adminClient.from("bills").select("id, bill_number, status, due_date, bill_date, scheduled_payment_date, updated_at").in("id", billIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (invoicesResponse.error) {
    throw invoicesResponse.error;
  }

  if (billsResponse.error) {
    throw billsResponse.error;
  }

  return {
    billsById: new Map((billsResponse.data ?? []).map((row) => [asString(row.id), row as Record<string, unknown>])),
    invoicesById: new Map((invoicesResponse.data ?? []).map((row) => [asString(row.id), row as Record<string, unknown>])),
  };
};

const buildAdminPaymentRow = ({
  billsById,
  businessNameById,
  invoicesById,
  payment,
}: {
  billsById: Map<string, Record<string, unknown>>;
  businessNameById: Map<string, string>;
  invoicesById: Map<string, Record<string, unknown>>;
  payment: Record<string, unknown>;
}) => {
  const invoice = invoicesById.get(asString(payment.invoice_id)) ?? null;
  const bill = billsById.get(asString(payment.bill_id)) ?? null;

  return {
    amount: asNumber(payment.amount),
    businessId: asString(payment.business_id),
    businessName: businessNameById.get(asString(payment.business_id)) ?? "Workspace",
    date: asString(payment.created_at),
    gatewayResponse: asNullableString(payment.gateway_response),
    marketplaceRouting: buildMarketplaceRoutingSummary(payment.metadata),
    paymentId: asString(payment.id),
    paymentReference: asString(payment.payment_reference),
    paymentType: asString(payment.payment_type),
    isTestData: isMarkedTestData(payment),
    reconciliation: buildPaymentReconciliationSummary({
      bill,
      invoice,
      payment,
    }),
    status: asString(payment.status),
  };
};

const buildAdminPayoutRow = ({
  businessNameById,
  payout,
}: {
  businessNameById: Map<string, string>;
  payout: Record<string, unknown>;
}) => {
  const bill = Array.isArray((payout as Record<string, unknown>).bill) ? (payout as Record<string, unknown>).bill[0] : (payout as Record<string, unknown>).bill;
  const vendor = Array.isArray((payout as Record<string, unknown>).vendor) ? (payout as Record<string, unknown>).vendor[0] : (payout as Record<string, unknown>).vendor;
  const bank = Array.isArray((payout as Record<string, unknown>).bank) ? (payout as Record<string, unknown>).bank[0] : (payout as Record<string, unknown>).bank;

  return {
    amount: asNumber((payout as Record<string, unknown>).amount),
    bankName: asNullableString((bank as Record<string, unknown> | null | undefined)?.name ?? null),
    billNumber: asNullableString((bill as Record<string, unknown> | null | undefined)?.bill_number ?? null),
    businessId: asString((payout as Record<string, unknown>).business_id),
    businessName: businessNameById.get(asString((payout as Record<string, unknown>).business_id)) ?? "Workspace",
    cancelledAt: asNullableString((payout as Record<string, unknown>).cancelled_at ?? null),
    completedAt: asNullableString((payout as Record<string, unknown>).completed_at ?? null),
    createdAt: asString((payout as Record<string, unknown>).created_at),
    currency: asString((payout as Record<string, unknown>).currency) || "NGN",
    failureReason: asNullableString((payout as Record<string, unknown>).failure_reason ?? null),
    failedAt: asNullableString((payout as Record<string, unknown>).failed_at ?? null),
    lastAttemptAt: asNullableString((payout as Record<string, unknown>).last_attempt_at ?? null),
    nextRetryAt: asNullableString((payout as Record<string, unknown>).next_retry_at ?? null),
    payoutId: asString((payout as Record<string, unknown>).id),
    isTestData: isMarkedTestData(payout),
    providerReference: asNullableString((payout as Record<string, unknown>).provider_reference ?? null),
    providerTransferCode: asNullableString((payout as Record<string, unknown>).provider_transfer_code ?? null),
    recipientBankCode: asNullableString((bank as Record<string, unknown> | null | undefined)?.bank_code ?? null),
    retryCount: asNumber((payout as Record<string, unknown>).retry_count),
    scheduledFor: asNullableString((payout as Record<string, unknown>).scheduled_for ?? null),
    status: asString((payout as Record<string, unknown>).status),
    submittedAt: asNullableString((payout as Record<string, unknown>).submitted_at ?? null),
    vendorName: asNullableString((vendor as Record<string, unknown> | null | undefined)?.business_name ?? null),
  };
};

const buildAdminReceivableRow = ({
  businessNameById,
  customer,
  invoice,
  payment,
}: {
  businessNameById: Map<string, string>;
  customer: Record<string, unknown> | null;
  invoice: Record<string, unknown>;
  payment: Record<string, unknown> | null;
}) => ({
  amountPaid: asNumber(invoice.amount_paid),
  balanceDue: asNumber(invoice.balance_due),
  businessId: asString(invoice.business_id),
  businessName: businessNameById.get(asString(invoice.business_id)) ?? "Workspace",
  currency: asString(invoice.currency) || "NGN",
  customerEmail: asNullableString(customer?.email),
  customerName: asNullableString(customer?.name) ?? "Unknown customer",
  dueDate: asNullableString(invoice.due_date),
  invoiceId: asString(invoice.id),
  invoiceNumber: asString(invoice.invoice_number),
  isTestData: payment ? isMarkedTestData(payment) : false,
  issueDate: asString(invoice.issue_date),
  paidAt: asNullableString(invoice.paid_at),
  paymentGateway: asNullableString(payment?.gateway),
  paymentReference: asNullableString(payment?.payment_reference),
  paymentStatus: asNullableString(payment?.status),
  status: asString(invoice.status),
  totalAmount: asNumber(invoice.total_amount),
});

const getAppBaseUrl = (_request: Request) => {
  const configuredUrl = Deno.env.get("APP_BASE_URL")?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/$/, "");
  }

  throw new Error("APP_BASE_URL is required for admin-triggered email links.");
};

const sendViaResend = async ({
  fromAddress,
  html,
  recipientEmail,
  resendApiKey,
  subject,
  text,
}: {
  fromAddress: string;
  html: string;
  recipientEmail: string;
  resendApiKey: string;
  subject: string;
  text: string;
}) => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [recipientEmail],
      subject,
      html,
      text,
    }),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage =
      typeof payload?.message === "string" ? payload.message : "The email provider rejected the delivery request.";
    throw new Error(errorMessage);
  }

  return payload as { id?: string };
};

const sendPasswordResetEmail = async ({
  adminClient,
  email,
  request,
}: {
  adminClient: ReturnType<typeof createClient>;
  email: string;
  request: Request;
}) => {
  const redirectTo = `${getAppBaseUrl(request)}/reset-password`;
  const resendApiKey = Deno.env.get("RESEND_API_KEY")?.trim() ?? "";
  const fromAddress = Deno.env.get("EMAIL_FROM_ADDRESS")?.trim() ?? "";

  const response = await adminClient.auth.admin.generateLink({
    email,
    options: {
      redirectTo,
    },
    type: "recovery",
  });

  if (response.error) {
    throw response.error;
  }

  const actionLink = typeof response.data.properties?.action_link === "string"
    ? response.data.properties.action_link
    : "";

  if (!actionLink) {
    throw new Error("The password reset link could not be generated.");
  }

  if (!resendApiKey || !fromAddress) {
    throw new Error("Password reset email delivery is not configured. Add RESEND_API_KEY and EMAIL_FROM_ADDRESS.");
  }

  const emailContent = buildPasswordResetEmail({
    actionLink,
    recipientEmail: email,
    appBaseUrl: getAppBaseUrl(request),
    recipientName: asString(response.data.user?.user_metadata?.full_name ?? response.data.user?.user_metadata?.name ?? "").trim() || null,
    requestedByAdmin: true,
  });

  await sendViaResend({
    fromAddress,
    html: emailContent.html,
    recipientEmail: email,
    resendApiKey,
    subject: emailContent.subject,
    text: emailContent.text,
  });

  return {
    actionLink,
    email,
    redirectTo,
  };
};

const listAllAuthUsers = async (adminClient: ReturnType<typeof createClient>) => {
  const users: AuthUserRecord[] = [];
  let page = 1;
  const perPage = 200;

  while (true) {
    const response = await adminClient.auth.admin.listUsers({
      page,
      perPage,
    });

    if (response.error) {
      throw response.error;
    }

    const pageUsers = (response.data.users ?? []) as AuthUserRecord[];
    users.push(...pageUsers);

    if (pageUsers.length < perPage) {
      break;
    }

    page += 1;
  }

  return users;
};

const globalDeletionTables = [
  "business_members",
  "business_subscriptions",
  "customers",
  "vendors",
  "invoices",
  "bills",
  "payments",
  "workspace_payouts",
  "bill_attachments",
] as const;

type GlobalDeletionTable = (typeof globalDeletionTables)[number];

type GlobalDataDeletionPlan = {
  protectedSuperAdminIds: string[];
  targetUserIds: string[];
  targetBusinessIds: string[];
  records: Record<GlobalDeletionTable, number>;
  totalRecords: number;
};

const buildGlobalDataDeletionPlan = async (
  adminClient: ReturnType<typeof createClient>,
): Promise<GlobalDataDeletionPlan> => {
  const [authUsers, adminUsersResponse, businessesResponse] = await Promise.all([
    listAllAuthUsers(adminClient),
    adminClient.from("admin_users").select("user_id, role"),
    adminClient.from("businesses").select("id, owner_user_id"),
  ]);

  if (adminUsersResponse.error) throw adminUsersResponse.error;
  if (businessesResponse.error) throw businessesResponse.error;

  const protectedSuperAdminIds = (adminUsersResponse.data ?? [])
    .filter((row) => asString(row.role) === "super_admin")
    .map((row) => asString(row.user_id))
    .filter(Boolean);
  const targetUserIds = selectNonSuperAdminUserIds(
    authUsers.map((authUser) => authUser.id),
    protectedSuperAdminIds,
  );
  const targetUserIdSet = new Set(targetUserIds);
  const targetBusinessIds = (businessesResponse.data ?? [])
    .filter((row) => targetUserIdSet.has(asString(row.owner_user_id)))
    .map((row) => asString(row.id))
    .filter(Boolean);

  const records = Object.fromEntries(
    await Promise.all(globalDeletionTables.map(async (table) => {
      if (targetBusinessIds.length === 0) {
        return [table, 0] as const;
      }

      const response = await adminClient
        .from(table)
        .select("id", { count: "exact", head: true })
        .in("business_id", targetBusinessIds);
      if (response.error) throw response.error;
      return [table, response.count ?? 0] as const;
    })),
  ) as Record<GlobalDeletionTable, number>;

  const totalRecords = targetUserIds.length + targetBusinessIds.length + Object.values(records).reduce((sum, count) => sum + count, 0);

  return {
    protectedSuperAdminIds,
    targetUserIds,
    targetBusinessIds,
    records,
    totalRecords,
  };
};

const removeBillAttachmentFiles = async (
  adminClient: ReturnType<typeof createClient>,
  businessIds: string[],
) => {
  if (businessIds.length === 0) return;

  const response = await adminClient
    .from("bill_attachments")
    .select("storage_path")
    .in("business_id", businessIds);
  if (response.error) throw response.error;

  const paths = (response.data ?? [])
    .map((row) => asString(row.storage_path))
    .filter(Boolean);

  for (let index = 0; index < paths.length; index += 100) {
    const removal = await adminClient.storage.from("bill-attachments").remove(paths.slice(index, index + 100));
    if (removal.error) throw removal.error;
  }
};

const getActorAuditBusinessId = async (adminClient: ReturnType<typeof createClient>, actorUserId: string) => {
  const { data: directBusiness } = await adminClient
    .from("businesses")
    .select("id")
    .eq("owner_user_id", actorUserId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (directBusiness?.id) {
    return directBusiness.id as string;
  }

  const { data: membership } = await adminClient
    .from("business_members")
    .select("business_id")
    .eq("user_id", actorUserId)
    .eq("status", "active")
    .order("joined_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membership?.business_id) {
    return membership.business_id as string;
  }

  const { data: anyBusiness } = await adminClient
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return (anyBusiness?.id as string | null) ?? null;
};

const insertAdminAuditLog = async ({
  action,
  actorUserId,
  adminClient,
  businessId,
  detail,
  entityId,
  entityType,
  summary,
}: {
  action: string;
  actorUserId: string;
  adminClient: ReturnType<typeof createClient>;
  businessId: string | null;
  detail?: Record<string, unknown>;
  entityId?: string | null;
  entityType: string;
  summary: string;
}) => {
  const resolvedBusinessId = businessId ?? await getActorAuditBusinessId(adminClient, actorUserId);

  if (!resolvedBusinessId) {
    return;
  }

  await adminClient.from("audit_logs").insert({
    action,
    actor_user_id: actorUserId,
    business_id: resolvedBusinessId,
    detail: {
      admin_action: true,
      ...(detail ?? {}),
    },
    entity_id: entityId ?? null,
    entity_type: entityType,
    summary,
  });
};

type WorkspaceSupportAdminClient = SupabaseClient;

const createAdminWorkspaceSupportAccessToken = async ({
  adminClient,
  adminUserId,
  anonKey,
  sessionId,
  supabaseUrl,
  targetUserId,
}: {
  adminClient: WorkspaceSupportAdminClient;
  adminUserId: string;
  anonKey: string;
  sessionId: string;
  supabaseUrl: string;
  targetUserId: string;
}) => {
  const targetResponse = await adminClient.auth.admin.getUserById(targetUserId);
  if (targetResponse.error) throw targetResponse.error;
  const targetUser = targetResponse.data.user;
  if (!targetUser?.email) throw new Error("The selected workspace user does not have an email sign-in address.");

  const originalMetadata = asRecord(targetUser.app_metadata);
  let accessToken: string | null = null;
  let temporaryMetadataWasSet = false;
  let sessionCreationError: unknown;
  let sessionCreationFailed = false;

  try {
    const metadataResponse = await adminClient.auth.admin.updateUserById(targetUserId, {
      app_metadata: {
        ...originalMetadata,
        moniger_admin_support_admin_id: adminUserId,
        moniger_admin_support_session_id: sessionId,
      },
    });
    if (metadataResponse.error) throw metadataResponse.error;
    temporaryMetadataWasSet = true;

    const linkResponse = await adminClient.auth.admin.generateLink({
      email: targetUser.email,
      type: "magiclink",
    });
    if (linkResponse.error) throw linkResponse.error;
    const tokenHash = asString(linkResponse.data.properties?.hashed_token);
    if (!tokenHash) throw new Error("Supabase did not return a one-time workspace sign-in token.");

    const targetAuthClient = createClient(supabaseUrl, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    const verificationResponse = await targetAuthClient.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    if (verificationResponse.error) throw verificationResponse.error;
    const supportSession = verificationResponse.data.session;
    if (!supportSession?.access_token || supportSession.user.id !== targetUserId) {
      throw new Error("Supabase did not create a session for the selected workspace user.");
    }

    const tokenClaims = readJwtClaims(`Bearer ${supportSession.access_token}`);
    const tokenMetadata = asRecord(tokenClaims?.app_metadata);
    if (
      asString(tokenClaims?.sub) !== targetUserId ||
      asString(tokenMetadata.moniger_admin_support_session_id) !== sessionId ||
      asString(tokenMetadata.moniger_admin_support_admin_id) !== adminUserId
    ) {
      throw new Error("The workspace support session token was missing its scoped support claims.");
    }

    accessToken = supportSession.access_token;
    const revokeRefreshTokenResponse = await adminClient.auth.admin.signOut(accessToken, "local");
    if (revokeRefreshTokenResponse.error) throw revokeRefreshTokenResponse.error;
  } catch (error) {
    sessionCreationError = error;
    sessionCreationFailed = true;
  }

  if (temporaryMetadataWasSet) {
    const latestTargetResponse = await adminClient.auth.admin.getUserById(targetUserId);
    if (latestTargetResponse.error) throw latestTargetResponse.error;
    const latestMetadata = asRecord(latestTargetResponse.data.user.app_metadata);
    if (asString(latestMetadata.moniger_admin_support_session_id) === sessionId) {
      const restoredMetadata = { ...latestMetadata };
      for (const key of ["moniger_admin_support_admin_id", "moniger_admin_support_session_id"]) {
        if (Object.prototype.hasOwnProperty.call(originalMetadata, key)) {
          restoredMetadata[key] = originalMetadata[key];
        } else {
          delete restoredMetadata[key];
        }
      }
      const restoreResponse = await adminClient.auth.admin.updateUserById(targetUserId, {
        app_metadata: restoredMetadata,
      });
      if (restoreResponse.error) throw restoreResponse.error;
    }
  }

  if (sessionCreationFailed) {
    throw sessionCreationError;
  }

  if (!accessToken) throw new Error("The workspace support session could not be created.");
  return accessToken;
};

const getAnnouncementStatus = ({
  expiresAt,
  publishedAt,
}: {
  expiresAt: string | null;
  publishedAt: string | null;
}) => {
  const now = Date.now();

  if (expiresAt && new Date(expiresAt).getTime() < now) {
    return "expired";
  }

  if (publishedAt && new Date(publishedAt).getTime() <= now) {
    return "live";
  }

  return "scheduled";
};

const defaultBillingCatalog = {
  business: { amount: 8000, billingCycle: "monthly", currency: "NGN" },
  growth: { amount: 5000, billingCycle: "monthly", currency: "NGN" },
  starter: { amount: 0, billingCycle: "free", currency: "NGN" },
} as const;

const getDefaultSubscriptionConfig = (plan: "business" | "growth" | "starter") =>
  defaultBillingCatalog[plan] ?? defaultBillingCatalog.starter;

const normalizeSubscriptionStatus = (
  value: string,
): "active" | "cancelled" | "expired" | "past_due" | "paused" | "trial" => {
  if (value === "trial" || value === "past_due" || value === "paused" || value === "cancelled" || value === "expired") {
    return value;
  }

  return "active";
};

const normalizeBillingCycle = (
  value: string,
): "annual" | "free" | "manual" | "monthly" => {
  if (value === "annual" || value === "free" || value === "manual") {
    return value;
  }

  return "monthly";
};

const getMonthlyRecurringValue = ({
  amount,
  billingCycle,
  status,
}: {
  amount: number;
  billingCycle: "annual" | "free" | "manual" | "monthly";
  status: "active" | "cancelled" | "expired" | "past_due" | "paused" | "trial";
}) => {
  if (status === "cancelled" || billingCycle === "free") {
    return 0;
  }

  if (billingCycle === "annual") {
    return amount / 12;
  }

  if (billingCycle === "manual") {
    return 0;
  }

  return amount;
};

const groupLatestHealthChecks = (rows: Array<Record<string, unknown>>) => {
  const latestByService = new Map<string, Record<string, unknown>>();

  for (const row of rows) {
    const service = asString(row.service);
    if (!service || latestByService.has(service)) {
      continue;
    }

    latestByService.set(service, row);
  }

  return Array.from(latestByService.values()).map((row) => ({
    checkedAt: asString(row.checked_at),
    responseMs: row.response_ms === null ? null : asNumber(row.response_ms),
    service: asString(row.service),
    status: asString(row.status) as "degraded" | "down" | "operational",
  }));
};

const buildSubscriptionRows = async (adminClient: ReturnType<typeof createClient>) => {
  const [businessRows, subscriptionsResponse] = await Promise.all([
    buildBusinessRows(adminClient),
    adminClient.from("business_subscriptions").select("*"),
  ]);

  if (subscriptionsResponse.error) {
    throw subscriptionsResponse.error;
  }

  const subscriptionsByBusinessId = new Map(
    (subscriptionsResponse.data ?? []).map((row) => [asString(row.business_id), row]),
  );

  return businessRows.map((business) => {
    const subscription = subscriptionsByBusinessId.get(business.businessId);
    const plan = (asString(subscription?.plan) || business.plan) as "business" | "growth" | "starter";
    const defaults = getDefaultSubscriptionConfig(plan);
    const status = normalizeSubscriptionStatus(
      asString(subscription?.status) || (business.status === "suspended" ? "paused" : "active"),
    );
    const billingCycle = normalizeBillingCycle(asString(subscription?.billing_cycle) || defaults.billingCycle);
    const amount = subscription?.amount === null || typeof subscription?.amount === "undefined"
      ? defaults.amount
      : asNumber(subscription.amount);

    return {
      amount,
      billingCycle,
      businessId: business.businessId,
      businessName: business.businessName,
      cancelAtPeriodEnd: Boolean(subscription?.cancel_at_period_end),
      cancelledAt: asNullableString(subscription?.cancelled_at),
      currency: asString(subscription?.currency) || business.defaultCurrency || defaults.currency,
      nextRenewalAt: asNullableString(subscription?.next_renewal_at),
      notes: asNullableString(subscription?.notes),
      ownerEmail: business.ownerEmail,
      isTestData: business.isTestData,
      plan,
      provider: asString(subscription?.provider) || "manual",
      providerCustomerId: asNullableString(subscription?.provider_customer_id),
      providerPlanCode: asNullableString(subscription?.provider_plan_code),
      providerSubscriptionId: asNullableString(subscription?.provider_subscription_id),
      startedAt: asString(subscription?.started_at) || business.createdAt,
      status,
      updatedAt: asNullableString(subscription?.updated_at),
    };
  });
};

const getResponseTimeSamples = (rows: Array<Record<string, unknown>>) => {
  const hourlyBuckets = new Map<string, number[]>();

  for (const row of rows) {
    if (row.response_ms === null || !row.checked_at) {
      continue;
    }

    const checkedAt = new Date(asString(row.checked_at));
    const label = `${checkedAt.getHours().toString().padStart(2, "0")}:00`;
    const existing = hourlyBuckets.get(label) ?? [];
    existing.push(asNumber(row.response_ms));
    hourlyBuckets.set(label, existing);
  }

  return Array.from(hourlyBuckets.entries())
    .slice(-12)
    .map(([label, samples]) => ({
      label,
      value: Math.round(samples.reduce((sum, sample) => sum + sample, 0) / samples.length),
    }));
};

const pingService = async ({
  adminClient,
  check,
  service,
}: {
  adminClient: ReturnType<typeof createClient>;
  check: () => Promise<void>;
  service: string;
}) => {
  const startedAt = performance.now();

  try {
    await check();
    const responseMs = toResponseMs(startedAt);
    await adminClient.from("platform_health_checks").insert({
      response_ms: responseMs,
      service,
      status: "operational",
    });

    return {
      checkedAt: new Date().toISOString(),
      responseMs,
      service,
      status: "operational" as const,
    };
  } catch (error) {
    const responseMs = toResponseMs(startedAt);
    await adminClient.from("platform_health_checks").insert({
      response_ms: responseMs,
      service,
      status: "down",
    });

    return {
      checkedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : "Service unavailable",
      responseMs,
      service,
      status: "down" as const,
    };
  }
};

const resolveAuthUserById = async (
  adminClient: ReturnType<typeof createClient>,
  userId: string,
) => {
  const response = await adminClient.auth.admin.getUserById(userId);

  if (response.error) {
    throw response.error;
  }

  const authUser = response.data.user;
  if (!authUser) {
    throw new Error("That user no longer exists.");
  }

  return authUser as AuthUserRecord;
};

const recordAnnouncementNotifications = async ({
  adminClient,
  announcement,
}: {
  adminClient: ReturnType<typeof createClient>;
  announcement: {
    body: string;
    id: string;
    published_at: string | null;
    target: string;
    target_filters: Record<string, unknown>;
    title: string;
  };
}) => {
  if (!announcement.published_at) {
    return;
  }

  const { data: businessMembers } = await adminClient
    .from("business_members")
    .select("business_id, user_id")
    .eq("status", "active");

  const { data: businessOverrides } = await adminClient
    .from("business_admin_overrides")
    .select("business_id, plan");

  const planByBusinessId = new Map(
    (businessOverrides ?? []).map((row) => [asString(row.business_id), asString(row.plan) || "starter"]),
  );
  const customBusinessIds = Array.isArray(announcement.target_filters.businessIds)
    ? announcement.target_filters.businessIds.map((businessId) => String(businessId))
    : [];
  const targetUserIds = Array.isArray(announcement.target_filters.userIds)
    ? announcement.target_filters.userIds.map((userId) => String(userId))
    : [];
  const seenRecipients = new Set<string>();
  const rows = (businessMembers ?? [])
    .filter((row) => {
      const userId = asString(row.user_id);
      const businessPlan = planByBusinessId.get(asString(row.business_id)) ?? "starter";

      if (targetUserIds.length > 0) {
        return targetUserIds.includes(userId);
      }

      if (announcement.target === "all") {
        return true;
      }

      if (announcement.target === "starter" || announcement.target === "growth" || announcement.target === "business") {
        return businessPlan === announcement.target;
      }

      return customBusinessIds.includes(asString(row.business_id));
    })
    .filter((row) => {
      const uniqueKey = `${asString(row.business_id)}:${asString(row.user_id)}`;

      if (seenRecipients.has(uniqueKey)) {
        return false;
      }

      seenRecipients.add(uniqueKey);
      return true;
    })
    .map((row) => ({
      body: announcement.body,
      business_id: row.business_id,
      link: "/dashboard",
      recipient_user_id: row.user_id,
      title: announcement.title,
      type: "system",
    }));

  if (rows.length === 0) {
    return;
  }

  await adminClient.from("notifications").insert(rows);
};

const buildBusinessRows = async (adminClient: ReturnType<typeof createClient>) => {
  const [
    businessesResponse,
    overridesResponse,
    invoiceCountsResponse,
    memberCountsResponse,
    authUsers,
  ] = await Promise.all([
    adminClient.from("businesses").select("id, name, email, created_at, owner_user_id, default_currency, is_test_data"),
    adminClient.from("business_admin_overrides").select(
      "business_id, status, plan, payouts_frozen, payout_approval_threshold_amount, payout_limit_per_transaction_amount, payout_limit_daily_amount, payout_limit_weekly_amount",
    ),
    adminClient.from("invoices").select("id, business_id"),
    adminClient.from("business_members").select("id, business_id").eq("status", "active"),
    listAllAuthUsers(adminClient),
  ]);

  if (businessesResponse.error) throw businessesResponse.error;
  if (overridesResponse.error) throw overridesResponse.error;
  if (invoiceCountsResponse.error) throw invoiceCountsResponse.error;
  if (memberCountsResponse.error) throw memberCountsResponse.error;

  const authUserById = new Map(authUsers.map((user) => [user.id, user]));
  const overridesByBusinessId = new Map(
    (overridesResponse.data ?? []).map((row) => [asString(row.business_id), row]),
  );
  const invoiceCountByBusinessId = new Map<string, number>();
  const memberCountByBusinessId = new Map<string, number>();

  for (const row of invoiceCountsResponse.data ?? []) {
    const businessId = asString(row.business_id);
    invoiceCountByBusinessId.set(businessId, (invoiceCountByBusinessId.get(businessId) ?? 0) + 1);
  }

  for (const row of memberCountsResponse.data ?? []) {
    const businessId = asString(row.business_id);
    memberCountByBusinessId.set(businessId, (memberCountByBusinessId.get(businessId) ?? 0) + 1);
  }

  return (businessesResponse.data ?? []).map((business) => {
    const override = overridesByBusinessId.get(asString(business.id));
    const owner = authUserById.get(asString(business.owner_user_id));

    return {
      businessId: asString(business.id),
      businessName: asString(business.name),
      createdAt: asString(business.created_at),
      defaultCurrency: asString(business.default_currency) || "NGN",
      email: asNullableString(business.email),
      isTestData: Boolean(business.is_test_data),
      invoiceCount: invoiceCountByBusinessId.get(asString(business.id)) ?? 0,
      memberCount: memberCountByBusinessId.get(asString(business.id)) ?? 0,
      ownerEmail: owner?.email ?? "Unknown",
      ownerName: typeof owner?.user_metadata?.name === "string" ? owner.user_metadata.name : null,
      plan: (asString(override?.plan) || "starter") as "business" | "growth" | "starter",
      payoutsFrozen: Boolean(asRecord(override ?? {}).payouts_frozen),
      payoutApprovalThresholdAmount: asNumber(asRecord(override ?? {}).payout_approval_threshold_amount),
      payoutLimitDailyAmount: asNumber(asRecord(override ?? {}).payout_limit_daily_amount),
      payoutLimitPerTransactionAmount: asNumber(asRecord(override ?? {}).payout_limit_per_transaction_amount),
      payoutLimitWeeklyAmount: asNumber(asRecord(override ?? {}).payout_limit_weekly_amount),
      status: (asString(override?.status) || "active") as "active" | "pending" | "suspended",
    };
  });
};

const buildUserRows = async (adminClient: ReturnType<typeof createClient>, search = "") => {
  const [userOverridesResponse, businessMembersResponse, businessesResponse, authUsers] = await Promise.all([
    adminClient.from("user_admin_overrides").select("user_id, status"),
    adminClient.from("business_members").select("user_id, role, business_id, status"),
    adminClient.from("businesses").select("id, name, owner_user_id"),
    listAllAuthUsers(adminClient),
  ]);

  if (userOverridesResponse.error) throw userOverridesResponse.error;
  if (businessMembersResponse.error) throw businessMembersResponse.error;
  if (businessesResponse.error) throw businessesResponse.error;

  const businessNameById = new Map((businessesResponse.data ?? []).map((business) => [asString(business.id), asString(business.name)]));
  const businessOwnerById = new Map((businessesResponse.data ?? []).map((business) => [asString(business.id), asString(business.owner_user_id)]));
  const overrideByUserId = new Map((userOverridesResponse.data ?? []).map((row) => [asString(row.user_id), asString(row.status)]));
  const membersByUserId = new Map<string, Array<Record<string, unknown>>>();

  for (const member of businessMembersResponse.data ?? []) {
    const userId = asString(member.user_id);
    const existing = membersByUserId.get(userId) ?? [];
    existing.push(asRecord(member));
    membersByUserId.set(userId, existing);
  }

  return authUsers.map((authUser) => {
    const memberships = membersByUserId.get(authUser.id) ?? [];
    const workspaceNames = memberships.map((membership) => businessNameById.get(asString(membership.business_id)) ?? "Workspace");
    const workspaceOptions = memberships
      .filter((membership) => asString(membership.status) === "active" || businessOwnerById.get(asString(membership.business_id)) === authUser.id)
      .map((membership) => ({
        businessId: asString(membership.business_id),
        businessName: businessNameById.get(asString(membership.business_id)) ?? "Workspace",
      }))
      .filter((workspace) => workspace.businessId);
    const accessibleBusinessIds = new Set(workspaceOptions.map((workspace) => workspace.businessId));
    for (const [businessId, ownerUserId] of businessOwnerById) {
      if (ownerUserId === authUser.id && !accessibleBusinessIds.has(businessId)) {
        workspaceOptions.push({ businessId, businessName: businessNameById.get(businessId) ?? "Workspace" });
        workspaceNames.push(businessNameById.get(businessId) ?? "Workspace");
      }
    }
    const role = asString(memberships[0]?.role) || "viewer";
    const authFactors = Array.isArray((authUser.app_metadata ?? {}).providers)
      ? (authUser.app_metadata?.providers as unknown[])
      : [];
    const isTestUser = isClearlyTestAuthUser(authUser);

    return {
      email: authUser.email ?? "Unknown",
      fullName: typeof authUser.user_metadata?.name === "string" ? authUser.user_metadata.name : null,
      isTestUser,
      lastActive: authUser.last_sign_in_at ?? null,
      mfaEnabled: authFactors.length > 1 || Boolean((authUser.app_metadata ?? {}).aal),
      role,
      status: (overrideByUserId.get(authUser.id) || (authUser.last_sign_in_at ? "active" : "inactive")) as "active" | "inactive" | "suspended",
      userId: authUser.id,
      workspaces: workspaceNames,
      workspaceOptions,
    };
  }).filter((row) => {
    if (!search) {
      return true;
    }

    return `${row.email} ${row.fullName ?? ""} ${row.workspaces.join(" ")}`.toLowerCase().includes(search);
  });
};

const buildVendorRows = async (adminClient: ReturnType<typeof createClient>) => {
  const [vendorsResponse, businessesResponse, banksResponse, billsResponse] = await Promise.all([
    adminClient.from("vendors").select("id, business_id, business_name, contact_name, email, phone, account_name, account_number, bank_name, bank_id, created_at, is_test_data").order("created_at", { ascending: false }),
    adminClient.from("businesses").select("id, name"),
    adminClient.from("banks").select("id, name"),
    adminClient.from("bills").select("vendor_id, total_amount, amount_paid, status"),
  ]);

  if (vendorsResponse.error) throw vendorsResponse.error;
  if (businessesResponse.error) throw businessesResponse.error;
  if (banksResponse.error) throw banksResponse.error;
  if (billsResponse.error) throw billsResponse.error;

  const businessNameById = new Map((businessesResponse.data ?? []).map((business) => [asString(business.id), asString(business.name)]));
  const bankNameById = new Map((banksResponse.data ?? []).map((bank) => [asString(bank.id), asString(bank.name)]));
  const billTotalsByVendorId = new Map<string, { billCount: number; totalPaid: number }>();

  for (const bill of billsResponse.data ?? []) {
    const vendorId = asString(bill.vendor_id);
    const current = billTotalsByVendorId.get(vendorId) ?? { billCount: 0, totalPaid: 0 };
    const amountPaid = asNumber(bill.amount_paid);
    const totalAmount = asNumber(bill.total_amount);

    billTotalsByVendorId.set(vendorId, {
      billCount: current.billCount + 1,
      totalPaid: current.totalPaid + (asString(bill.status) === "paid" ? Math.max(amountPaid, totalAmount) : amountPaid),
    });
  }

  return (vendorsResponse.data ?? []).map((vendor) => {
    const vendorId = asString(vendor.id);
    const totals = billTotalsByVendorId.get(vendorId) ?? { billCount: 0, totalPaid: 0 };

    return {
      accountName: asNullableString(vendor.account_name),
      accountNumber: asNullableString(vendor.account_number),
      bankName: bankNameById.get(asString(vendor.bank_id)) ?? asNullableString(vendor.bank_name),
      billCount: totals.billCount,
      businessId: asString(vendor.business_id),
      businessName: businessNameById.get(asString(vendor.business_id)) ?? "Unknown workspace",
      contactName: asNullableString(vendor.contact_name),
      createdAt: asString(vendor.created_at),
      email: asNullableString(vendor.email),
      isTestData: Boolean(vendor.is_test_data),
      phone: asNullableString(vendor.phone),
      totalPaid: totals.totalPaid,
      vendorId,
      vendorName: asString(vendor.business_name),
    };
  });
};

const getOwnedBusinessNames = async (adminClient: ReturnType<typeof createClient>, userId: string) => {
  const response = await adminClient
    .from("businesses")
    .select("name")
    .eq("owner_user_id", userId)
    .order("created_at", { ascending: true });

  if (response.error) {
    throw response.error;
  }

  return (response.data ?? []).map((row) => asString(row.name)).filter(Boolean);
};

const buildOverview = async (adminClient: ReturnType<typeof createClient>) => {
  const [businessRows, subscriptionRows, invoicesResponse, paymentsResponse, healthChecksResponse, webhookEventsResponse, authUsers] = await Promise.all([
    buildBusinessRows(adminClient),
    buildSubscriptionRows(adminClient),
    adminClient.from("invoices").select("id, business_id, created_at, total_amount"),
    adminClient.from("payments").select("id, amount, status, created_at, paid_on"),
    adminClient.from("platform_health_checks").select("*").order("checked_at", { ascending: false }).limit(200),
    adminClient.from("platform_webhook_events").select("*").order("received_at", { ascending: false }).limit(20),
    listAllAuthUsers(adminClient),
  ]);

  if (invoicesResponse.error) throw invoicesResponse.error;
  if (paymentsResponse.error) throw paymentsResponse.error;
  if (healthChecksResponse.error) throw healthChecksResponse.error;
  if (webhookEventsResponse.error) throw webhookEventsResponse.error;

  const now = new Date();
  const currentMonth = monthStamp(now.toISOString());
  const previousWindowStart = new Date(now);
  previousWindowStart.setDate(previousWindowStart.getDate() - 60);
  const recentWindowStart = new Date(now);
  recentWindowStart.setDate(recentWindowStart.getDate() - 30);
  const currentDate = todayDate();
  const healthRows = (healthChecksResponse.data ?? []).map((row) => asRecord(row));
  const latestHealthChecks = groupLatestHealthChecks(healthRows);
  const uptimeOperationalChecks = latestHealthChecks.filter((row) => row.status === "operational").length;
  const uptimeLabel = latestHealthChecks.length === 0
    ? "100.0%"
    : `${((uptimeOperationalChecks / latestHealthChecks.length) * 100).toFixed(1)}%`;

  const currentWindowUsers = authUsers.filter((user) => {
    const createdAt = asNullableString(user.created_at);
    return createdAt ? new Date(createdAt) >= recentWindowStart : false;
  }).length;
  const previousWindowUsers = authUsers.filter((user) => {
    const createdAt = asNullableString(user.created_at);
    if (!createdAt) {
      return false;
    }

    const createdDate = new Date(createdAt);
    return createdDate >= previousWindowStart && createdDate < recentWindowStart;
  }).length;

  const activeUsersChangePct = previousWindowUsers === 0
    ? currentWindowUsers > 0 ? 100 : 0
    : Math.round(((currentWindowUsers - previousWindowUsers) / previousWindowUsers) * 100);

  const registrationBuckets = new Map<string, number>();
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    registrationBuckets.set(date.toISOString().slice(0, 10), 0);
  }

  for (const business of businessRows) {
    const key = business.createdAt.slice(0, 10);
    if (registrationBuckets.has(key)) {
      registrationBuckets.set(key, (registrationBuckets.get(key) ?? 0) + 1);
    }
  }

  const recentRegistrations = Array.from(registrationBuckets.entries()).map(([date, count]) => ({
    count,
    date,
    label: date.slice(5),
  }));

  const latestBusinesses = [...businessRows]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, 5);

  const completedPayments = (paymentsResponse.data ?? []).filter((payment) => asString(payment.status) === "completed");
  const completedPaymentsAmount = completedPayments.reduce((sum, payment) => sum + asNumber(payment.amount), 0);
  const platformRevenueThisMonth = subscriptionRows.reduce(
    (sum, row) => sum + getMonthlyRecurringValue({
      amount: row.amount,
      billingCycle: row.billingCycle,
      status: row.status,
    }),
    0,
  );
  const paymentsConfirmedToday = completedPayments.filter((payment) => asString(payment.paid_on) === currentDate).length;
  const invoiceVolumeToday = (invoicesResponse.data ?? []).filter((invoice) => asString(invoice.created_at).slice(0, 10) === currentDate).length;
  const failedWebhookEvents24h = (webhookEventsResponse.data ?? []).filter((event) => {
    const receivedAt = asNullableString(event.received_at);
    return asString(event.status) === "failed" && receivedAt ? new Date(receivedAt).getTime() >= now.getTime() - (24 * 60 * 60 * 1000) : false;
  }).length;

  return {
    generatedAt: new Date().toISOString(),
    health: {
      allSystemsOperational: latestHealthChecks.every((row) => row.status === "operational"),
      failedWebhookEvents24h,
      invoiceVolumeToday,
      paymentsConfirmedToday,
      responseTimeSamples: getResponseTimeSamples(healthRows.filter((row) => asString(row.service) === "Supabase Database")),
      services: latestHealthChecks,
      uptimeLabel,
      webhookEvents: (webhookEventsResponse.data ?? []).map((row) => ({
        amount: row.amount === null ? null : asNumber(row.amount),
        businessName: "Platform",
        eventType: asString(row.event_type),
        id: asString(row.id),
        processingTimeMs: row.processing_time_ms === null ? null : asNumber(row.processing_time_ms),
        receivedAt: asString(row.received_at),
        status: asString(row.status),
      })),
    },
    latestBusinesses,
    metrics: {
      activeUsers: {
        changePct: activeUsersChangePct,
        value: currentWindowUsers,
      },
      platformRevenueThisMonth,
      platformUptime: uptimeLabel,
      totalBusinesses: {
        monthlyDelta: businessRows.filter((row) => monthStamp(row.createdAt) === currentMonth).length,
        value: businessRows.length,
      },
      totalInvoices: (invoicesResponse.data ?? []).length,
      totalPaymentsProcessed: completedPaymentsAmount,
    },
    recentRegistrations,
  };
};

const sendBusinessNotice = async ({
  adminClient,
  businessId,
  message,
}: {
  adminClient: ReturnType<typeof createClient>;
  businessId: string;
  message: string;
}) => {
  const { data: business } = await adminClient.from("businesses").select("name").eq("id", businessId).maybeSingle();
  const { data: members } = await adminClient
    .from("business_members")
    .select("user_id")
    .eq("business_id", businessId)
    .eq("status", "active");

  if ((members ?? []).length === 0) {
    return;
  }

  await adminClient.from("notifications").insert(
    (members ?? []).map((member) => ({
      body: message,
      business_id: businessId,
      link: "/dashboard",
      recipient_user_id: member.user_id,
      title: `Notice from Moniger`,
      type: "system",
    })),
  );

  await adminClient.from("announcements").insert({
    body: message,
    created_by: null,
    published_at: new Date().toISOString(),
    target: "all",
    target_filters: { businessIds: [businessId] },
    title: `Notice for ${asString(business?.name) || "workspace"}`,
    type: "info",
  });
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }
  const bodyLimitResponse = await enforceRequestBodyLimit({ corsHeaders, maxBytes: 64 * 1024, request, requireJson: true });
  if (bodyLimitResponse) return bodyLimitResponse;

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    return json({ error: "Supabase environment variables are not configured for the admin console." }, 500);
  }

  const authHeader = request.headers.get("Authorization");
  if (!authHeader) {
    return json({ error: "Missing authorization header." }, 401);
  }

  const requestClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
  });
  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const {
    data: { user },
    error: userError,
  } = await requestClient.auth.getUser();

  if (userError || !user) {
    return json({ error: "You need an active session before using the admin console." }, 401);
  }

  const { data: adminAccess } = await adminClient
    .from("admin_users")
    .select("id, role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminAccess) {
    return json({ error: "Access denied. This area is restricted." }, 403);
  }

  let requestBody: AdminConsoleRequest;

  try {
    const parsedRequestBody = await request.json();
    if (!isJsonRecord(parsedRequestBody)) return json({ error: "The admin console request body is invalid." }, 400);
    requestBody = parsedRequestBody as unknown as AdminConsoleRequest;
  } catch {
    return json({ error: "The admin console request body is invalid." }, 400);
  }

  if (typeof requestBody.action !== "string" || requestBody.action.length < 1 || requestBody.action.length > 120) {
    return json({ error: "The admin action is invalid." }, 400);
  }
  if (requestBody.payload != null && !isJsonRecord(requestBody.payload)) {
    return json({ error: "The admin action payload is invalid." }, 400);
  }

  const payload = requestBody.payload ?? {};
  const highImpactAction = isHighImpactAdminAction(requestBody.action);
  const rateLimitResponse = await enforceEdgeRateLimit({
    actorKey: user.id,
    adminClient,
    corsHeaders,
    maxRequests: highImpactAction ? 12 : 90,
    request,
    scope: `admin-console:${requestBody.action}`,
    windowSeconds: 60,
  });
  if (rateLimitResponse) return rateLimitResponse;

  if (requestBody.action.startsWith("support.workspace.")) {
    const [assuranceResponse, factorsResponse] = await Promise.all([
      requestClient.auth.mfa.getAuthenticatorAssuranceLevel(),
      requestClient.auth.mfa.listFactors(),
    ]);

    if (assuranceResponse.error || factorsResponse.error) {
      return json({ error: "Could not verify the admin MFA state. Refresh the admin session and try again." }, 503);
    }

    const assurance = assuranceResponse.data;
    const hasVerifiedFactor = factorsResponse.data.all.some((factor) => factor.status === "verified");
    const requiresMfa = hasVerifiedFactor
      && assurance.currentLevel !== assurance.nextLevel
      && assurance.nextLevel === "aal2";

    if (requiresMfa) {
      const claims = readJwtClaims(authHeader);
      const authSessionId = asString(claims?.session_id);
      const recoveryResponse = authSessionId
        ? await requestClient.rpc("has_mfa_recovery_session", { p_session_id: authSessionId })
        : { data: false, error: null };

      if (recoveryResponse.error || recoveryResponse.data !== true) {
        return json({ error: "Verify your authenticator before opening a workspace verification session." }, 403);
      }
    }
  }

  try {
    switch (requestBody.action) {
      case "overview": {
        return json(await buildOverview(adminClient));
      }

      case "businesses.list": {
        const search = normalizeSearch(payload.search);
        const statusFilter = normalizeSearch(payload.status);
        const planFilter = normalizeSearch(payload.plan);
        const joinedFilter = normalizeSearch(payload.joined);
        const rows = await buildBusinessRows(adminClient);
        const now = new Date();
        const currentMonth = monthStamp(now.toISOString());
        const lastMonthDate = new Date(now);
        lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
        const lastMonth = monthStamp(lastMonthDate.toISOString());
        const filteredRows = rows.filter((row) => {
          if (search) {
            const haystack = `${row.businessId} ${row.businessName} ${row.ownerEmail}`.toLowerCase();
            if (!haystack.includes(search)) {
              return false;
            }
          }

          if (statusFilter && statusFilter !== "all" && row.status !== statusFilter) {
            return false;
          }

          if (planFilter && planFilter !== "all" && row.plan !== planFilter) {
            return false;
          }

          if (joinedFilter === "this month" && monthStamp(row.createdAt) !== currentMonth) {
            return false;
          }

          if (joinedFilter === "last month" && monthStamp(row.createdAt) !== lastMonth) {
            return false;
          }

          return true;
        });

        return json({
          rows: filteredRows.sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
          total: filteredRows.length,
        });
      }

      case "businesses.detail": {
        const businessId = asString(payload.businessId);
        if (!businessId) {
          return json({ error: "Business id is required." }, 400);
        }

        const [businessRows, businessResponse, profilesResponse, membersResponse, customersResponse, invoicesResponse, billsResponse, paymentsResponse, auditResponse, overrideResponse] = await Promise.all([
          buildBusinessRows(adminClient),
          adminClient.from("businesses").select("*").eq("id", businessId).maybeSingle(),
          adminClient.from("profiles").select("id, full_name, phone"),
          adminClient.from("business_members").select("*").eq("business_id", businessId).order("joined_at", { ascending: false }),
          adminClient.from("customers").select("id, name").eq("business_id", businessId),
          adminClient.from("invoices").select("id, invoice_number, total_amount, status, customer_id").eq("business_id", businessId).order("created_at", { ascending: false }).limit(10),
          adminClient.from("bills").select("id").eq("business_id", businessId),
          adminClient.from("payments").select("id, amount, status").eq("business_id", businessId),
          adminClient.from("audit_logs").select("*").eq("business_id", businessId).order("created_at", { ascending: false }).limit(20),
          adminClient.from("business_admin_overrides").select(
            "business_id, payouts_frozen, payout_approval_threshold_amount, payout_limit_per_transaction_amount, payout_limit_daily_amount, payout_limit_weekly_amount",
          ).eq("business_id", businessId).maybeSingle(),
        ]);

        if (businessResponse.error) throw businessResponse.error;
        if (profilesResponse.error) throw profilesResponse.error;
        if (membersResponse.error) throw membersResponse.error;
        if (customersResponse.error) throw customersResponse.error;
        if (invoicesResponse.error) throw invoicesResponse.error;
        if (billsResponse.error) throw billsResponse.error;
        if (paymentsResponse.error) throw paymentsResponse.error;
        if (auditResponse.error) throw auditResponse.error;
        if (overrideResponse.error) throw overrideResponse.error;

        const businessListRow = businessRows.find((row) => row.businessId === businessId);
        if (!businessResponse.data || !businessListRow) {
          return json({ error: "Business not found." }, 404);
        }

        const authUsers = await listAllAuthUsers(adminClient);
        const authUserById = new Map(authUsers.map((authUser) => [authUser.id, authUser]));
        const profilesById = new Map((profilesResponse.data ?? []).map((profile) => [asString(profile.id), profile]));
        const customersById = new Map((customersResponse.data ?? []).map((customer) => [asString(customer.id), asString(customer.name)]));

        return json({
          activity: (auditResponse.data ?? []).map((row) => ({
            action: asString(row.action),
            createdAt: asString(row.created_at),
            detail: asRecord(row.detail),
            id: row.id as number | string,
            summary: asString(row.summary),
          })),
          business: {
            address: asNullableString(businessResponse.data.address),
            businessId,
            businessName: businessListRow.businessName,
            createdAt: businessListRow.createdAt,
            email: asNullableString(businessResponse.data.email),
            legalName: asNullableString(businessResponse.data.legal_name),
            ownerEmail: businessListRow.ownerEmail,
            ownerName: businessListRow.ownerName,
            phone: asNullableString(businessResponse.data.phone),
            plan: businessListRow.plan,
            payoutsFrozen: Boolean(overrideResponse.data?.payouts_frozen ?? businessListRow.payoutsFrozen),
            payoutApprovalThresholdAmount: asNumber(
              overrideResponse.data?.payout_approval_threshold_amount ?? businessListRow.payoutApprovalThresholdAmount,
            ),
            payoutLimitDailyAmount: asNumber(overrideResponse.data?.payout_limit_daily_amount ?? businessListRow.payoutLimitDailyAmount),
            payoutLimitPerTransactionAmount: asNumber(
              overrideResponse.data?.payout_limit_per_transaction_amount ?? businessListRow.payoutLimitPerTransactionAmount,
            ),
            payoutLimitWeeklyAmount: asNumber(overrideResponse.data?.payout_limit_weekly_amount ?? businessListRow.payoutLimitWeeklyAmount),
            status: businessListRow.status,
          },
          invoices: (invoicesResponse.data ?? []).map((invoice) => ({
            amount: asNumber(invoice.total_amount),
            customerName: customersById.get(asString(invoice.customer_id)) ?? "Customer",
            invoiceId: asString(invoice.id),
            invoiceNumber: asString(invoice.invoice_number),
            status: asString(invoice.status),
          })),
          members: (membersResponse.data ?? []).map((member) => {
            const profile = profilesById.get(asString(member.user_id));
            const authUser = authUserById.get(asString(member.user_id));

            return {
              email: authUser?.email ?? "Unknown",
              fullName: typeof profile?.full_name === "string" ? profile.full_name : null,
              lastActive: authUser?.last_sign_in_at ?? null,
              membershipId: asString(member.id),
              role: asString(member.role),
              status: asString(member.status),
              userId: asString(member.user_id),
            };
          }),
          stats: {
            totalBills: (billsResponse.data ?? []).length,
            totalInvoices: (invoicesResponse.data ?? []).length,
            totalPaymentsProcessed: (paymentsResponse.data ?? [])
              .filter((payment) => asString(payment.status) === "completed")
              .reduce((sum, payment) => sum + asNumber(payment.amount), 0),
          },
        });
      }

      case "businesses.invoices": {
        const businessId = asString(payload.businessId);
        const [businessResponse, customersResponse, invoicesResponse] = await Promise.all([
          adminClient.from("businesses").select("name").eq("id", businessId).maybeSingle(),
          adminClient.from("customers").select("id, name").eq("business_id", businessId),
          adminClient.from("invoices").select("id, invoice_number, issue_date, due_date, total_amount, status, customer_id").eq("business_id", businessId).order("created_at", { ascending: false }),
        ]);

        if (businessResponse.error) throw businessResponse.error;
        if (customersResponse.error) throw customersResponse.error;
        if (invoicesResponse.error) throw invoicesResponse.error;

        const customersById = new Map((customersResponse.data ?? []).map((customer) => [asString(customer.id), asString(customer.name)]));

        return json({
          businessName: asString(businessResponse.data?.name) || "Business",
          invoices: (invoicesResponse.data ?? []).map((invoice) => ({
            amount: asNumber(invoice.total_amount),
            customerName: customersById.get(asString(invoice.customer_id)) ?? "Customer",
            dueDate: asNullableString(invoice.due_date),
            invoiceId: asString(invoice.id),
            invoiceNumber: asString(invoice.invoice_number),
            issueDate: asString(invoice.issue_date),
            status: asString(invoice.status),
          })),
        });
      }

      case "businesses.export": {
        const businessId = asString(payload.businessId);
        const [business, members, invoices, bills, payments, audit] = await Promise.all([
          adminClient.from("businesses").select("*").eq("id", businessId).maybeSingle(),
          adminClient.from("business_members").select("*").eq("business_id", businessId),
          adminClient.from("invoices").select("*").eq("business_id", businessId),
          adminClient.from("bills").select("*").eq("business_id", businessId),
          adminClient.from("payments").select("*").eq("business_id", businessId),
          adminClient.from("audit_logs").select("*").eq("business_id", businessId).order("created_at", { ascending: false }),
        ]);

        await insertAdminAuditLog({
          action: "admin_business_exported",
          actorUserId: user.id,
          adminClient,
          businessId,
          detail: { business_id: businessId },
          entityId: businessId,
          entityType: "business",
          summary: "Business data exported",
        });

        return json({
          audit: audit.data ?? [],
          bills: bills.data ?? [],
          business: business.data ?? null,
          invoices: invoices.data ?? [],
          members: members.data ?? [],
          payments: payments.data ?? [],
        });
      }

      case "businesses.action": {
        const businessId = asString(payload.businessId);
        const action = asString(payload.type);
        const message = asString(payload.message);

        if (!businessId || !action) {
          return json({ error: "Missing business action context." }, 400);
        }

        if (action === "suspend" || action === "unsuspend") {
          const nextStatus = action === "suspend" ? "suspended" : "active";
          await adminClient.from("business_admin_overrides").upsert({
            business_id: businessId,
            status: nextStatus,
            updated_by: user.id,
          });
          await insertAdminAuditLog({
            action: `admin_business_${action}`,
            actorUserId: user.id,
            adminClient,
            businessId,
            detail: { business_id: businessId, next_status: nextStatus },
            entityId: businessId,
            entityType: "business",
            summary: action === "suspend" ? "Business suspended" : "Business restored",
          });
          return json({ ok: true });
        }

        if (action === "freeze_payouts" || action === "unfreeze_payouts") {
          const payoutsFrozen = action === "freeze_payouts";
          await adminClient.from("business_admin_overrides").upsert({
            business_id: businessId,
            payouts_frozen: payoutsFrozen,
            updated_by: user.id,
          });
          await insertAdminAuditLog({
            action: payoutsFrozen ? "admin_business_payouts_frozen" : "admin_business_payouts_unfrozen",
            actorUserId: user.id,
            adminClient,
            businessId,
            detail: { business_id: businessId, payouts_frozen: payoutsFrozen },
            entityId: businessId,
            entityType: "business",
            summary: payoutsFrozen ? "Business payouts frozen" : "Business payouts unfrozen",
          });
          return json({ ok: true });
        }

        if (action === "set_payout_threshold") {
          const thresholdAmount = asNumber(payload.thresholdAmount);

          if (!Number.isFinite(thresholdAmount) || thresholdAmount < 0) {
            return json({ error: "Enter a valid payout approval threshold." }, 400);
          }

          await adminClient.from("business_admin_overrides").upsert({
            business_id: businessId,
            payout_approval_threshold_amount: thresholdAmount,
            updated_by: user.id,
          });

          await insertAdminAuditLog({
            action: "admin_business_payout_threshold_updated",
            actorUserId: user.id,
            adminClient,
            businessId,
            detail: { business_id: businessId, payout_approval_threshold_amount: thresholdAmount },
            entityId: businessId,
            entityType: "business",
            summary: "Business payout approval threshold updated",
          });

          return json({ ok: true });
        }

        if (action === "set_payout_limits") {
          const perTransactionAmount = asNumber(payload.perTransactionAmount);
          const dailyAmount = asNumber(payload.dailyAmount);
          const weeklyAmount = asNumber(payload.weeklyAmount);

          if (
            !Number.isFinite(perTransactionAmount) ||
            perTransactionAmount < 0 ||
            !Number.isFinite(dailyAmount) ||
            dailyAmount < 0 ||
            !Number.isFinite(weeklyAmount) ||
            weeklyAmount < 0
          ) {
            return json({ error: "Enter valid payout limits." }, 400);
          }

          await adminClient.from("business_admin_overrides").upsert({
            business_id: businessId,
            payout_limit_daily_amount: dailyAmount,
            payout_limit_per_transaction_amount: perTransactionAmount,
            payout_limit_weekly_amount: weeklyAmount,
            updated_by: user.id,
          });

          await insertAdminAuditLog({
            action: "admin_business_payout_limits_updated",
            actorUserId: user.id,
            adminClient,
            businessId,
            detail: {
              business_id: businessId,
              payout_limit_daily_amount: dailyAmount,
              payout_limit_per_transaction_amount: perTransactionAmount,
              payout_limit_weekly_amount: weeklyAmount,
            },
            entityId: businessId,
            entityType: "business",
            summary: "Business payout limits updated",
          });

          return json({ ok: true });
        }

        if (action === "send_notice") {
          if (!message) {
            return json({ error: "Notice message is required." }, 400);
          }

          await sendBusinessNotice({
            adminClient,
            businessId,
            message,
          });
          await insertAdminAuditLog({
            action: "admin_business_notice_sent",
            actorUserId: user.id,
            adminClient,
            businessId,
            detail: { business_id: businessId, message },
            entityId: businessId,
            entityType: "business",
            summary: "Business notice sent",
          });
          return json({ ok: true });
        }

        if (action === "delete") {
          if (asString(adminAccess.role) !== "super_admin") {
            return json({ error: "Only super admins can delete businesses." }, 403);
          }

          await adminClient.from("businesses").delete().eq("id", businessId);
          await insertAdminAuditLog({
            action: "admin_business_deleted",
            actorUserId: user.id,
            adminClient,
            businessId,
            detail: { business_id: businessId },
            entityId: businessId,
            entityType: "business",
            summary: "Business deleted",
          });
          return json({ ok: true });
        }

        if (action === "impersonate") {
          return json({ error: "Workspace access now requires a reason and a read-only support session." }, 400);
        }

        return json({ error: "Unsupported business action." }, 400);
      }

      case "support.workspace.start": {
        if (asString(adminAccess.role) !== "super_admin") {
          return json({ error: "Only super admins can open workspace support sessions." }, 403);
        }

        const businessId = asString(payload.businessId).trim();
        const requestedTargetUserId = asString(payload.targetUserId).trim();
        const reason = asString(payload.reason).trim();

        if (!businessId || reason.length < 12 || reason.length > 500) {
          return json({ error: "Choose a workspace and enter a reason between 12 and 500 characters." }, 400);
        }

        const businessResponse = await adminClient
          .from("businesses")
          .select("id, name, owner_user_id")
          .eq("id", businessId)
          .maybeSingle();

        if (businessResponse.error) throw businessResponse.error;
        if (!businessResponse.data) return json({ error: "Workspace not found." }, 404);

        const targetUserId = requestedTargetUserId || asString(businessResponse.data.owner_user_id);
        const isOwner = targetUserId === asString(businessResponse.data.owner_user_id);

        const targetAdminResponse = await adminClient
          .from("admin_users")
          .select("user_id")
          .eq("user_id", targetUserId)
          .maybeSingle();
        if (targetAdminResponse.error) throw targetAdminResponse.error;
        if (targetAdminResponse.data) return json({ error: "Admin accounts cannot be opened in workspace support mode." }, 403);

        if (!isOwner) {
          const membershipResponse = await adminClient
            .from("business_members")
            .select("id")
            .eq("business_id", businessId)
            .eq("user_id", targetUserId)
            .eq("status", "active")
            .maybeSingle();

          if (membershipResponse.error) throw membershipResponse.error;
          if (!membershipResponse.data) return json({ error: "That user does not have active access to this workspace." }, 403);
        }

        const [targetAuthResponse, targetProfileResponse] = await Promise.all([
          adminClient.auth.admin.getUserById(targetUserId),
          adminClient.from("profiles").select("full_name").eq("id", targetUserId).maybeSingle(),
        ]);
        if (targetAuthResponse.error) throw targetAuthResponse.error;
        if (targetProfileResponse.error) throw targetProfileResponse.error;
        const targetAuthUserEmail = asString(targetAuthResponse.data.user?.email);
        if (!targetAuthUserEmail) return json({ error: "The selected user has no email address for a temporary workspace session." }, 400);
        const targetDisplayName = asString(targetProfileResponse.data?.full_name) || targetAuthUserEmail;

        const expiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
        const sessionResponse = await adminClient
          .from("admin_workspace_support_sessions")
          .insert({
            admin_user_id: user.id,
            business_id: businessId,
            expires_at: expiresAt,
            reason,
            target_user_id: targetUserId,
          })
          .select("id, expires_at")
          .single();

        if (sessionResponse.error) throw sessionResponse.error;

        const startAuditResponse = await adminClient.from("audit_logs").insert({
          action: "admin_workspace_support_started",
          actor_user_id: user.id,
          business_id: businessId,
          detail: {
            admin_action: true,
            expires_at: expiresAt,
            reason,
            support_session_id: asString(sessionResponse.data.id),
            target_user_id: targetUserId,
          },
          entity_id: asString(sessionResponse.data.id),
          entity_type: "admin_workspace_support_session",
          summary: "Admin opened a read-only workspace support session",
        });
        if (startAuditResponse.error) {
          await adminClient
            .from("admin_workspace_support_sessions")
            .update({ ended_at: new Date().toISOString() })
            .eq("id", asString(sessionResponse.data.id))
            .eq("admin_user_id", user.id);
          throw startAuditResponse.error;
        }

        const sessionId = asString(sessionResponse.data.id);
        let supportAccessToken: string;
        try {
          supportAccessToken = await createAdminWorkspaceSupportAccessToken({
            adminClient,
            adminUserId: user.id,
            anonKey: supabaseAnonKey,
            sessionId,
            supabaseUrl,
            targetUserId,
          });
        } catch (error) {
          const endedAt = new Date().toISOString();
          await adminClient
            .from("admin_workspace_support_sessions")
            .update({ ended_at: endedAt })
            .eq("id", sessionId)
            .eq("admin_user_id", user.id)
            .is("ended_at", null);
          await adminClient.from("audit_logs").insert({
            action: "admin_workspace_support_login_failed",
            actor_user_id: user.id,
            business_id: businessId,
            detail: {
              support_session_id: sessionId,
              target_user_id: targetUserId,
            },
            entity_id: sessionId,
            entity_type: "admin_workspace_support_session",
            summary: "Admin workspace support login failed",
          });
          throw error;
        }

        return json({
          accessToken: supportAccessToken,
          adminUserId: user.id,
          adminEmail: asString(user.email),
          businessId,
          expiresAt: asString(sessionResponse.data.expires_at),
          reason,
          sessionId,
          targetEmail: asString(targetAuthUserEmail),
          targetName: asString(targetDisplayName),
          targetUserId,
          workspaceName: asString(businessResponse.data.name),
        });
      }

      case "support.workspace.snapshot": {
        if (asString(adminAccess.role) !== "super_admin") {
          return json({ error: "Only super admins can view workspace verification sessions." }, 403);
        }

        const sessionId = asString(payload.sessionId).trim();
        if (!sessionId) return json({ error: "Support session id is required." }, 400);

        const sessionResponse = await adminClient
          .from("admin_workspace_support_sessions")
          .select("id, admin_user_id, target_user_id, business_id, reason, expires_at, ended_at")
          .eq("id", sessionId)
          .eq("admin_user_id", user.id)
          .maybeSingle();

        if (sessionResponse.error) throw sessionResponse.error;
        const supportSession = sessionResponse.data;
        if (!supportSession || supportSession.ended_at) {
          return json({ error: "This verification session has ended or is unavailable." }, 404);
        }
        if (new Date(asString(supportSession.expires_at)).getTime() <= Date.now()) {
          return json({ error: "This verification session has expired. Start a new session to continue." }, 410);
        }

        const businessId = asString(supportSession.business_id);
        const targetUserId = asString(supportSession.target_user_id);
        const [business, subscription, members, invoices, bills, customers, vendors, payments, wallet, targetProfile, targetAuth] = await Promise.all([
          adminClient.from("businesses").select("id, name, legal_name, email, phone, address, default_currency, created_at").eq("id", businessId).maybeSingle(),
          adminClient.from("business_subscriptions").select("plan, status, amount, currency, billing_cycle, next_renewal_at, provider, updated_at").eq("business_id", businessId).maybeSingle(),
          adminClient.from("business_members").select("id, user_id, role, status, joined_at").eq("business_id", businessId).order("joined_at", { ascending: true }),
          adminClient.from("invoices").select("id, invoice_number, issue_date, due_date, status, total_amount, amount_paid, balance_due, currency, created_at", { count: "exact" }).eq("business_id", businessId).order("created_at", { ascending: false }).limit(10),
          adminClient.from("bills").select("id, bill_number, bill_date, due_date, status, total_amount, amount_paid, balance_due, currency, vendor_id, created_at", { count: "exact" }).eq("business_id", businessId).order("created_at", { ascending: false }).limit(10),
          adminClient.from("customers").select("id, name, email, phone, created_at", { count: "exact" }).eq("business_id", businessId).order("created_at", { ascending: false }).limit(10),
          adminClient.from("vendors").select("id, business_name, contact_name, email, phone, created_at", { count: "exact" }).eq("business_id", businessId).order("created_at", { ascending: false }).limit(10),
          adminClient.from("payments").select("id, amount, status, payment_reference, paid_on, counterparty_name, created_at", { count: "exact" }).eq("business_id", businessId).order("created_at", { ascending: false }).limit(10),
          adminClient.from("workspace_wallets").select("currency, balance, reserved_balance, available_balance, last_funded_at").eq("business_id", businessId).maybeSingle(),
          adminClient.from("profiles").select("full_name").eq("id", targetUserId).maybeSingle(),
          adminClient.auth.admin.getUserById(targetUserId),
        ]);

        for (const response of [business, subscription, members, invoices, bills, customers, vendors, payments, wallet, targetProfile]) {
          if (response.error) throw response.error;
        }
        if (targetAuth.error) throw targetAuth.error;
        const businessRecord = business.data;
        if (!businessRecord) return json({ error: "Workspace not found." }, 404);

        const memberIds = (members.data ?? []).map((member) => asString(member.user_id));
        const profilesResponse = memberIds.length
          ? await adminClient.from("profiles").select("id, full_name").in("id", memberIds)
          : { data: [], error: null };
        if (profilesResponse.error) throw profilesResponse.error;
        const profileNameById = new Map((profilesResponse.data ?? []).map((profile) => [asString(profile.id), asNullableString(profile.full_name)]));
        const now = new Date().toISOString();
        const viewedResponse = await adminClient
          .from("admin_workspace_support_sessions")
          .update({ last_viewed_at: now })
          .eq("id", sessionId)
          .eq("admin_user_id", user.id)
          .is("ended_at", null);
        if (viewedResponse.error) throw viewedResponse.error;

        return json({
          business: {
            address: asNullableString(businessRecord.address),
            createdAt: asString(businessRecord.created_at),
            currency: asString(businessRecord.default_currency) || "NGN",
            email: asNullableString(businessRecord.email),
            id: businessId,
            legalName: asNullableString(businessRecord.legal_name),
            name: asString(businessRecord.name),
            phone: asNullableString(businessRecord.phone),
          },
          bills: (bills.data ?? []).map((row) => ({
            amount: asNumber(row.total_amount),
            amountPaid: asNumber(row.amount_paid),
            billDate: asString(row.bill_date),
            billNumber: asString(row.bill_number),
            currency: asString(row.currency) || asString(businessRecord.default_currency) || "NGN",
            dueDate: asNullableString(row.due_date),
            id: asString(row.id),
            status: asString(row.status),
          })),
          customers: (customers.data ?? []).map((row) => ({
            createdAt: asString(row.created_at),
            email: asNullableString(row.email),
            id: asString(row.id),
            name: asString(row.name),
            phone: asNullableString(row.phone),
          })),
          invoices: (invoices.data ?? []).map((row) => ({
            amount: asNumber(row.total_amount),
            amountPaid: asNumber(row.amount_paid),
            currency: asString(row.currency) || asString(businessRecord.default_currency) || "NGN",
            dueDate: asNullableString(row.due_date),
            id: asString(row.id),
            invoiceNumber: asString(row.invoice_number),
            issueDate: asString(row.issue_date),
            status: asString(row.status),
          })),
          members: (members.data ?? []).map((row) => ({
            joinedAt: asString(row.joined_at),
            name: profileNameById.get(asString(row.user_id)) ?? "Workspace member",
            role: asString(row.role),
            status: asString(row.status),
          })),
          payments: (payments.data ?? []).map((row) => ({
            amount: asNumber(row.amount),
            createdAt: asString(row.created_at),
            currency: asString(businessRecord.default_currency) || "NGN",
            id: asString(row.id),
            paidOn: asNullableString(row.paid_on),
            reference: asNullableString(row.payment_reference),
            status: asString(row.status),
            counterparty: asNullableString(row.counterparty_name),
          })),
          session: {
            expiresAt: asString(supportSession.expires_at),
            id: sessionId,
            reason: asString(supportSession.reason),
          },
          stats: {
            bills: bills.count ?? (bills.data ?? []).length,
            customers: customers.count ?? (customers.data ?? []).length,
            invoices: invoices.count ?? (invoices.data ?? []).length,
            members: (members.data ?? []).length,
            payments: payments.count ?? (payments.data ?? []).length,
            vendors: vendors.count ?? (vendors.data ?? []).length,
          },
          subscription: subscription.data ? {
            amount: asNumber(subscription.data.amount),
            billingCycle: asString(subscription.data.billing_cycle),
            currency: asString(subscription.data.currency) || asString(businessRecord.default_currency) || "NGN",
            nextRenewalAt: asNullableString(subscription.data.next_renewal_at),
            plan: asString(subscription.data.plan),
            provider: asString(subscription.data.provider),
            status: asString(subscription.data.status),
            updatedAt: asString(subscription.data.updated_at),
          } : null,
          target: {
            email: asNullableString(targetAuth.data.user.email),
            fullName: asNullableString(targetProfile.data?.full_name)
              ?? asNullableString(targetAuth.data.user.user_metadata?.name),
            userId: targetUserId,
          },
          vendors: (vendors.data ?? []).map((row) => ({
            businessName: asString(row.business_name),
            contactName: asNullableString(row.contact_name),
            createdAt: asString(row.created_at),
            email: asNullableString(row.email),
            id: asString(row.id),
            phone: asNullableString(row.phone),
          })),
          wallet: wallet.data ? {
            availableBalance: asNumber(wallet.data.available_balance),
            balance: asNumber(wallet.data.balance),
            currency: asString(wallet.data.currency) || "NGN",
            lastFundedAt: asNullableString(wallet.data.last_funded_at),
            reservedBalance: asNumber(wallet.data.reserved_balance),
          } : null,
        });
      }

      case "support.workspace.end": {
        if (asString(adminAccess.role) !== "super_admin") {
          return json({ error: "Only super admins can end workspace verification sessions." }, 403);
        }

        const sessionId = asString(payload.sessionId).trim();
        if (!sessionId) return json({ error: "Support session id is required." }, 400);

        const sessionResponse = await adminClient
          .from("admin_workspace_support_sessions")
          .select("id, business_id, target_user_id, reason, ended_at")
          .eq("id", sessionId)
          .eq("admin_user_id", user.id)
          .maybeSingle();
        if (sessionResponse.error) throw sessionResponse.error;
        if (!sessionResponse.data) return json({ error: "Support session not found." }, 404);
        if (sessionResponse.data.ended_at) return json({ ok: true });

        const endedAt = new Date().toISOString();
        const updateResponse = await adminClient
          .from("admin_workspace_support_sessions")
          .update({ ended_at: endedAt })
          .eq("id", sessionId)
          .eq("admin_user_id", user.id)
          .is("ended_at", null)
          .select("id")
          .maybeSingle();
        if (updateResponse.error) throw updateResponse.error;
        if (!updateResponse.data) return json({ ok: true });

        const endAuditResponse = await adminClient.from("audit_logs").insert({
          action: "admin_workspace_support_ended",
          actor_user_id: user.id,
          business_id: asString(sessionResponse.data.business_id),
          detail: {
            admin_action: true,
            reason: asString(sessionResponse.data.reason),
            support_session_id: sessionId,
            target_user_id: asString(sessionResponse.data.target_user_id),
          },
          entity_id: sessionId,
          entity_type: "admin_workspace_support_session",
          summary: "Admin ended read-only workspace verification",
        });
        if (endAuditResponse.error) throw endAuditResponse.error;
        return json({ ok: true });
      }

      case "users.list": {
        const search = normalizeSearch(payload.search);
        const rows = await buildUserRows(adminClient, search);

        return json({
          rows,
          total: rows.length,
        });
      }

      case "vendors.list": {
        const search = normalizeSearch(payload.search);
        const dataMode = normalizeSearch(payload.dataMode);
        const rows = (await buildVendorRows(adminClient)).filter((row) => {
          if (search && !`${row.vendorId} ${row.vendorName} ${row.businessName} ${row.contactName ?? ""} ${row.email ?? ""} ${row.bankName ?? ""}`.toLowerCase().includes(search)) {
            return false;
          }

          if (dataMode === "test" && !row.isTestData) return false;
          if (dataMode === "live" && row.isTestData) return false;
          return true;
        });

        return json({
          rows,
          total: rows.length,
        });
      }

      case "users.action": {
        const targetUserId = asString(payload.userId);
        const action = asString(payload.type);

        if (!targetUserId || !action) {
          return json({ error: "Missing user action context." }, 400);
        }

        if (action === "suspend" || action === "unsuspend") {
          await adminClient.from("user_admin_overrides").upsert({
            status: action === "suspend" ? "suspended" : "active",
            updated_by: user.id,
            user_id: targetUserId,
          });

          await insertAdminAuditLog({
            action: action === "suspend" ? "admin_user_suspended" : "admin_user_restored",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: { target_user_id: targetUserId },
            entityId: targetUserId,
            entityType: "profile",
            summary: action === "suspend" ? "User suspended" : "User restored",
          });

          return json({ ok: true });
        }

        if (action === "delete") {
          if (asString(adminAccess.role) !== "super_admin") {
            return json({ error: "Only super admins can delete users." }, 403);
          }

          if (targetUserId === user.id) {
            return json({ error: "You cannot delete your own admin account from the admin console." }, 400);
          }

          const ownedBusinessNames = await getOwnedBusinessNames(adminClient, targetUserId);
          if (ownedBusinessNames.length > 0) {
            return json({
              error: `This user cannot be deleted yet because they still own workspace${ownedBusinessNames.length === 1 ? "" : "s"}: ${ownedBusinessNames.join(", ")}. Transfer or remove those workspaces first.`,
            }, 400);
          }

          const deleteResponse = await adminClient.auth.admin.deleteUser(targetUserId);
          if (deleteResponse.error) {
            throw deleteResponse.error;
          }

          await insertAdminAuditLog({
            action: "admin_user_deleted",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: { target_user_id: targetUserId },
            entityId: targetUserId,
            entityType: "profile",
            summary: "User deleted",
          });

          return json({ ok: true });
        }

        if (action === "reset_password") {
          const authUser = await resolveAuthUserById(adminClient, targetUserId);
          const email = asNullableString(authUser.email);

          if (!email) {
            return json({ error: "That account does not have an email address to reset." }, 400);
          }

          const { redirectTo } = await sendPasswordResetEmail({
            adminClient,
            email,
            request,
          });

          await insertAdminAuditLog({
            action: "admin_user_password_reset_requested",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              email,
              redirect_to: redirectTo,
              target_user_id: targetUserId,
            },
            entityId: targetUserId,
            entityType: "profile",
            summary: "Password reset requested",
          });

          return json({
            ok: true,
            message: `Password reset email sent to ${email}.`,
          });
        }

        if (action === "revoke_sessions") {
          await insertAdminAuditLog({
            action: "admin_user_sessions_revoked",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: { target_user_id: targetUserId },
            entityId: targetUserId,
            entityType: "profile",
            summary: "User sessions revoked",
          });

          return json({
            ok: true,
            message: "Session revocation recorded.",
          });
        }

        return json({ error: "Unsupported user action." }, 400);
      }

      case "subscriptions.list": {
        const search = normalizeSearch(payload.search);
        const statusFilter = normalizeSearch(payload.status);
        const planFilter = normalizeSearch(payload.plan);
        const billingCycleFilter = normalizeSearch(payload.billingCycle);
        const [rows, catalogResponse] = await Promise.all([
          buildSubscriptionRows(adminClient),
          adminClient.from("platform_config").select("value").eq("key", "billing_catalog").maybeSingle(),
        ]);
        if (catalogResponse.error) throw catalogResponse.error;
        const storedCatalog = asRecord(catalogResponse.data?.value);
        const now = Date.now();
        const filteredRows = rows.filter((row) => {
          if (search) {
            const haystack = `${row.businessId} ${row.businessName} ${row.ownerEmail} ${row.provider}`.toLowerCase();
            if (!haystack.includes(search)) {
              return false;
            }
          }

          if (statusFilter && statusFilter !== "all" && row.status !== statusFilter) {
            return false;
          }

          if (planFilter && planFilter !== "all" && row.plan !== planFilter) {
            return false;
          }

          if (billingCycleFilter && billingCycleFilter !== "all" && row.billingCycle !== billingCycleFilter) {
            return false;
          }

          return true;
        }).sort((left, right) => {
          const leftRenewal = left.nextRenewalAt ? new Date(left.nextRenewalAt).getTime() : Number.MAX_SAFE_INTEGER;
          const rightRenewal = right.nextRenewalAt ? new Date(right.nextRenewalAt).getTime() : Number.MAX_SAFE_INTEGER;
          return leftRenewal - rightRenewal;
        });

        return json({
          metrics: {
            activeSubscriptions: filteredRows.filter((row) => row.status === "active" || row.status === "trial").length,
            annualizedRevenue: filteredRows.reduce(
              (sum, row) =>
                sum + (
                  getMonthlyRecurringValue({
                    amount: row.amount,
                    billingCycle: row.billingCycle,
                    status: row.status,
                  }) * 12
                ),
              0,
            ),
            monthlyRecurringRevenue: filteredRows.reduce(
              (sum, row) =>
                sum + getMonthlyRecurringValue({
                  amount: row.amount,
                  billingCycle: row.billingCycle,
                  status: row.status,
                }),
              0,
            ),
            renewalsDueSoon: filteredRows.filter((row) => {
              if (!row.nextRenewalAt || row.status === "cancelled") {
                return false;
              }

              const renewalTime = new Date(row.nextRenewalAt).getTime();
              return renewalTime >= now && renewalTime <= now + (14 * 24 * 60 * 60 * 1000);
            }).length,
          },
          rows: filteredRows.map((row) => {
            const configuredPlan = asRecord(storedCatalog[row.plan]);
            const catalogMonthlyAmount = asNullableNumber(configuredPlan.amount) ?? getDefaultSubscriptionConfig(row.plan).amount;
            const providerPlanSubscriptionCount = row.providerPlanCode
              ? rows.filter((candidate) => candidate.providerPlanCode === row.providerPlanCode).length
              : 0;
            return {
              ...row,
              catalogAmount: row.billingCycle === "annual" ? catalogMonthlyAmount * 12 : catalogMonthlyAmount,
              providerPlanSubscriptionCount,
            };
          }),
          total: filteredRows.length,
        });
      }

      case "subscriptions.apply_catalog_price": {
        if (adminAccess.role !== "super_admin") {
          return json({ error: "Only Super Admins can update a Paystack subscription price." }, 403);
        }

        const businessId = asString(payload.businessId).trim();
        const confirmation = asString(payload.confirmation).trim();
        if (!businessId || confirmation !== "APPLY CURRENT PRICE") {
          return json({ error: "Confirm the current catalog price update before continuing." }, 400);
        }

        const secretKey = Deno.env.get("PAYSTACK_SECRET_KEY")?.trim() ?? "";
        if (!secretKey) return json({ error: "Paystack is not configured for subscription price updates." }, 503);

        const currentResponse = await adminClient
          .from("business_subscriptions")
          .select("business_id, plan, status, billing_cycle, amount, currency, provider, provider_plan_code, next_renewal_at")
          .eq("business_id", businessId)
          .maybeSingle();
        if (currentResponse.error) throw currentResponse.error;
        const current = currentResponse.data;
        if (!current) return json({ error: "Subscription not found." }, 404);

        const plan = asString(current.plan);
        const cycle = normalizeBillingCycle(asString(current.billing_cycle));
        const providerPlanCode = asString(current.provider_plan_code).trim();
        const currency = (asString(current.currency) || "NGN").toUpperCase();
        if ((plan !== "growth" && plan !== "business") || (cycle !== "monthly" && cycle !== "annual")) {
          return json({ error: "Only active Growth or Business monthly and annual Paystack subscriptions can be repriced." }, 409);
        }
        if (asString(current.provider).toLowerCase() !== "paystack" || !providerPlanCode) {
          return json({ error: "This workspace has no linked Paystack plan. Use the manual subscription editor for this record." }, 409);
        }

        const linkedResponse = await adminClient
          .from("business_subscriptions")
          .select("business_id, plan, billing_cycle, amount, currency, status")
          .eq("provider_plan_code", providerPlanCode);
        if (linkedResponse.error) throw linkedResponse.error;
        const linkedRows = linkedResponse.data ?? [];
        if (!linkedRows.length || linkedRows.some((row) =>
          asString(row.plan) !== plan ||
          normalizeBillingCycle(asString(row.billing_cycle)) !== cycle ||
          (asString(row.currency) || "NGN").toUpperCase() !== currency
        )) {
          return json({ error: "Subscriptions linked to this Paystack plan do not share one plan, cycle, and currency. Reconcile the records before changing the provider plan." }, 409);
        }

        const catalogResponse = await adminClient.from("platform_config").select("value").eq("key", "billing_catalog").maybeSingle();
        if (catalogResponse.error) throw catalogResponse.error;
        const catalogEntry = asRecord(asRecord(catalogResponse.data?.value)[plan]);
        const defaultAmount = getDefaultSubscriptionConfig(plan as "business" | "growth").amount;
        const catalogMonthlyAmount = asNullableNumber(catalogEntry.amount) ?? defaultAmount;
        const newAmount = cycle === "annual" ? catalogMonthlyAmount * 12 : catalogMonthlyAmount;
        if (!Number.isFinite(newAmount) || newAmount <= 0) return json({ error: "The current catalog price is invalid." }, 409);

        let providerPlan: Record<string, unknown>;
        try {
          const providerResponse = await fetch(`https://api.paystack.co/plan/${encodeURIComponent(providerPlanCode)}`, {
            headers: { Authorization: `Bearer ${secretKey}` },
          });
          const providerBody = asRecord(await providerResponse.json());
          const providerData = asRecord(providerBody.data);
          if (!providerResponse.ok || providerBody.status !== true) {
            return json({ error: "Paystack could not verify the current plan. No price was changed." }, 502);
          }
          providerPlan = providerData;
        } catch {
          return json({ error: "Paystack could not be reached. No price was changed." }, 502);
        }

        const expectedInterval = cycle === "annual" ? "annually" : "monthly";
        const providerAmount = asNullableNumber(providerPlan.amount);
        const expectedCurrentKobo = Math.round(asNumber(current.amount) * 100);
        const expectedCatalogKobo = Math.round(newAmount * 100);
        if (
          (asString(providerPlan.currency).toUpperCase() !== currency) ||
          asString(providerPlan.interval).toLowerCase() !== expectedInterval ||
          providerAmount === null
        ) {
          return json({ error: "Paystack’s plan amount or interval does not match the Moniger subscription records. Reconcile the provider and local values before retrying." }, 409);
        }

        const providerAlreadyAtCatalogPrice = Math.round(providerAmount) === expectedCatalogKobo;
        const supportedProviderAmounts = new Set([expectedCurrentKobo, expectedCatalogKobo]);
        if (
          !supportedProviderAmounts.has(Math.round(providerAmount)) ||
          linkedRows.some((row) => !supportedProviderAmounts.has(Math.round(asNumber(row.amount) * 100))) ||
          (!providerAlreadyAtCatalogPrice && linkedRows.some((row) => Math.round(asNumber(row.amount) * 100) !== expectedCurrentKobo))
        ) {
          return json({ error: "Paystack’s plan amount or interval does not match the Moniger subscription records. Reconcile the provider and local values before retrying." }, 409);
        }

        if (!providerAlreadyAtCatalogPrice) {
          try {
            const updateResponse = await fetch(`https://api.paystack.co/plan/${encodeURIComponent(providerPlanCode)}`, {
              method: "PUT",
              headers: {
                Authorization: `Bearer ${secretKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ amount: expectedCatalogKobo, update_existing_subscriptions: true }),
            });
            const updateBody = asRecord(await updateResponse.json());
            if (!updateResponse.ok || updateBody.status !== true) {
              return json({ error: "Paystack rejected the price update. Moniger’s recorded subscription amount is unchanged." }, 502);
            }
          } catch {
            return json({ error: "The Paystack update result could not be confirmed. Check the plan in Paystack before retrying." }, 502);
          }

          try {
            const confirmationResponse = await fetch(`https://api.paystack.co/plan/${encodeURIComponent(providerPlanCode)}`, {
              headers: { Authorization: `Bearer ${secretKey}` },
            });
            const confirmationBody = asRecord(await confirmationResponse.json());
            const confirmedPlan = asRecord(confirmationBody.data);
            if (
              !confirmationResponse.ok ||
              confirmationBody.status !== true ||
              Math.round(asNumber(confirmedPlan.amount)) !== expectedCatalogKobo ||
              asString(confirmedPlan.currency).toUpperCase() !== currency ||
              asString(confirmedPlan.interval).toLowerCase() !== expectedInterval
            ) {
              return json({ error: "Paystack accepted the update request, but its new plan price could not be confirmed. Check the plan in Paystack before retrying." }, 502);
            }
          } catch {
            return json({ error: "Paystack accepted the update request, but its new plan price could not be confirmed. Check the plan in Paystack before retrying." }, 502);
          }
        }

        const linkedBusinessIds = linkedRows.map((row) => asString(row.business_id));
        const localUpdateResponse = await adminClient
          .from("business_subscriptions")
          .update({ amount: newAmount, updated_by: user.id })
          .in("business_id", linkedBusinessIds)
          .eq("provider_plan_code", providerPlanCode);
        if (localUpdateResponse.error) {
          return json({ error: "Paystack accepted the new plan price, but Moniger could not update every linked record. Reconcile the subscription list before making another change." }, 500);
        }

        const auditResponse = await adminClient.from("audit_logs").insert({
          action: "admin_paystack_subscription_catalog_price_applied",
          actor_user_id: user.id,
          business_id: businessId,
          detail: {
            admin_action: true,
            billing_cycle: cycle,
            currency,
            linked_business_count: linkedBusinessIds.length,
            new_amount: newAmount,
            previous_amount: asNumber(current.amount),
            provider_already_at_catalog_price: providerAlreadyAtCatalogPrice,
            provider_plan_code: providerPlanCode,
            subscription_business_ids: linkedBusinessIds,
          },
          entity_id: businessId,
          entity_type: "subscription",
          summary: "Paystack subscription plan updated to the current catalog price",
        });
        if (auditResponse.error) {
          return json({ error: "Paystack and Moniger prices were updated, but the audit entry failed. Review admin audit logs before another change." }, 500);
        }

        return json({
          affectedSubscriptions: linkedBusinessIds.length,
          amount: newAmount,
          currency,
          effectiveAt: asNullableString(current.next_renewal_at),
          ok: true,
          reconciledProviderPrice: providerAlreadyAtCatalogPrice,
          providerPlanCode,
        });
      }

      case "subscriptions.update": {
        const businessId = asString(payload.businessId);
        if (!businessId) {
          return json({ error: "Business id is required." }, 400);
        }

        const plan = (asString(payload.plan) || "starter") as "business" | "growth" | "starter";
        const defaults = getDefaultSubscriptionConfig(plan);
        const status = normalizeSubscriptionStatus(asString(payload.status) || "active");
        const billingCycle = normalizeBillingCycle(asString(payload.billingCycle) || defaults.billingCycle);
        const amountValue = payload.amount === null || typeof payload.amount === "undefined"
          ? defaults.amount
          : asNumber(payload.amount);
        const nextRenewalAt = asNullableString(payload.nextRenewalAt);
        const cancelAtPeriodEnd = Boolean(payload.cancelAtPeriodEnd);
        const resetTrialEligibility = Boolean(payload.resetTrialEligibility);
        const { data: currentSubscription, error: currentSubscriptionError } = await adminClient
          .from("business_subscriptions")
          .select("status, provider, provider_plan_code")
          .eq("business_id", businessId)
          .maybeSingle<{ provider: string | null; provider_plan_code: string | null; status: string | null }>();
        if (currentSubscriptionError) {
          throw currentSubscriptionError;
        }
        if (status === "active" && currentSubscription?.status && currentSubscription.status !== "active" && adminAccess.role !== "super_admin") {
          return json({ error: "Only Super Admins can re-enable a disabled workspace subscription." }, 403);
        }
        if (resetTrialEligibility && adminAccess.role !== "super_admin") {
          return json({ error: "Only Super Admins can reset trial eligibility." }, 403);
        }
        if (asString(currentSubscription?.provider).toLowerCase() === "paystack" && asNullableString(currentSubscription?.provider_plan_code)) {
          return json({ error: "This subscription uses a Paystack plan. Use Apply current catalog price to update Paystack and the linked subscription records together." }, 409);
        }
        const cancelledAt = status === "cancelled"
          ? asNullableString(payload.cancelledAt) ?? new Date().toISOString()
          : null;

        const subscriptionUpdateResponse = await adminClient.from("business_subscriptions").upsert({
          amount: amountValue,
          billing_cycle: billingCycle,
          business_id: businessId,
          cancel_at_period_end: cancelAtPeriodEnd,
          cancelled_at: cancelledAt,
          currency: asString(payload.currency) || defaults.currency,
          expired_at: status === "expired" ? new Date().toISOString() : null,
          next_renewal_at: nextRenewalAt,
          notes: asNullableString(payload.notes),
          plan,
          provider: asString(payload.provider) || "manual",
          provider_customer_id: asNullableString(payload.providerCustomerId),
          provider_subscription_id: asNullableString(payload.providerSubscriptionId),
          started_at: asNullableString(payload.startedAt) ?? new Date().toISOString(),
          status,
          ...(resetTrialEligibility && plan === "starter"
            ? { trial_ends_at: null, trial_started_at: null, trial_used_at: null }
            : {}),
          updated_by: user.id,
        });

        if (subscriptionUpdateResponse.error) {
          throw subscriptionUpdateResponse.error;
        }

        const businessOverrideResponse = await adminClient.from("business_admin_overrides").upsert({
          business_id: businessId,
          plan,
          updated_by: user.id,
        });

        if (businessOverrideResponse.error) {
          throw businessOverrideResponse.error;
        }

        await insertAdminAuditLog({
          action: "admin_subscription_updated",
          actorUserId: user.id,
          adminClient,
          businessId,
          detail: {
            amount: amountValue,
            billing_cycle: billingCycle,
            business_id: businessId,
            cancel_at_period_end: cancelAtPeriodEnd,
            next_renewal_at: nextRenewalAt,
            plan,
            provider: asString(payload.provider) || "manual",
            reset_trial_eligibility: resetTrialEligibility && plan === "starter",
            status,
          },
          entityId: businessId,
          entityType: "subscription",
          summary: "Business subscription updated",
        });

        return json({ ok: true });
      }

      case "subscriptions.delete": {
        if (adminAccess.role !== "super_admin") {
          return json({ error: "Only Super Admins can delete subscriptions." }, 403);
        }

        const subscriptionIds = Array.from(new Set(
          (Array.isArray(payload.subscriptionIds) ? payload.subscriptionIds : [])
            .filter((value): value is string => typeof value === "string" && value.trim().length > 0),
        ));
        const reason = asString(payload.reason).trim();
        const confirmation = asString(payload.confirmation).trim();

        if (subscriptionIds.length === 0) {
          return json({ error: "Select at least one subscription." }, 400);
        }
        validateTestDataDeletionBatch(subscriptionIds.length);
        if (reason.length < 10) {
          return json({ error: "A cleanup reason of at least 10 characters is required." }, 400);
        }

        const [subscriptionsResponse, businessesResponse] = await Promise.all([
          adminClient.from("business_subscriptions").select("business_id, provider, provider_subscription_id").in("business_id", subscriptionIds),
          adminClient.from("businesses").select("id, is_test_data").in("id", subscriptionIds),
        ]);
        if (subscriptionsResponse.error) throw subscriptionsResponse.error;
        if (businessesResponse.error) throw businessesResponse.error;

        const businessById = new Map((businessesResponse.data ?? []).map((row) => [asString(row.id), row]));
        const rows = (subscriptionsResponse.data ?? []).map((row) => ({
          businessId: asString(row.business_id),
          provider: asString(row.provider).toLowerCase(),
          providerSubscriptionId: asNullableString(row.provider_subscription_id),
        }));
        const protectedRows = rows.filter((row) =>
          businessById.get(row.businessId)?.is_test_data !== true ||
          Boolean(row.providerSubscriptionId) ||
          row.provider !== "manual",
        );
        if (protectedRows.length > 0) {
          return json({
            error: "Only marked test subscriptions without provider billing links can be deleted. Provider-linked and live subscriptions are protected.",
            protectedBusinessIds: protectedRows.map((row) => row.businessId),
          }, 409);
        }
        if (rows.length !== subscriptionIds.length) {
          return json({ error: "One or more selected subscriptions no longer exist. Refresh and try again." }, 409);
        }

        const expectedConfirmation = `DELETE ${rows.length} SUBSCRIPTIONS`;
        if (confirmation !== expectedConfirmation) {
          return json({ error: `Type ${expectedConfirmation} to confirm this cleanup.` }, 400);
        }

        const deleteResponse = await adminClient.from("business_subscriptions").delete().in("business_id", subscriptionIds);
        if (deleteResponse.error) throw deleteResponse.error;
        const resetOverrideResponse = await adminClient.from("business_admin_overrides").delete().in("business_id", subscriptionIds);
        if (resetOverrideResponse.error) throw resetOverrideResponse.error;

        await insertAdminAuditLog({
          action: "admin_subscriptions_deleted",
          actorUserId: user.id,
          adminClient,
          businessId: subscriptionIds[0] ?? null,
          detail: {
            business_ids: subscriptionIds,
            confirmation,
            count: subscriptionIds.length,
            reason,
            scope: "marked_test_manual_subscriptions",
          },
          entityId: subscriptionIds[0] ?? null,
          entityType: "subscription",
          summary: "Marked test subscriptions deleted",
        });

        return json({ ok: true, deletedCount: subscriptionIds.length });
      }

      case "testData.mark": {
        if (!canManageTestData(adminAccess.role)) {
          return json({ error: "Only Super Admins can mark test data." }, 403);
        }

        const businessIds = Array.from(new Set(
          (Array.isArray(payload.businessIds) ? payload.businessIds : [])
            .filter((value): value is string => typeof value === "string" && value.trim().length > 0),
        ));
        const vendorIds = Array.from(new Set(
          (Array.isArray(payload.vendorIds) ? payload.vendorIds : [])
            .filter((value): value is string => typeof value === "string" && value.trim().length > 0),
        ));
        const reason = asString(payload.reason).trim();
        const confirmation = asString(payload.confirmation).trim();
        if (businessIds.length === 0 && vendorIds.length === 0) return json({ error: "Select at least one workspace or vendor." }, 400);
        const markedCount = businessIds.length || vendorIds.length;
        validateTestDataDeletionBatch(markedCount);
        if (reason.length < 10) return json({ error: "A reason of at least 10 characters is required." }, 400);
        const expectedConfirmation = businessIds.length > 0
          ? `MARK ${businessIds.length} BUSINESSES AS TEST`
          : `MARK ${vendorIds.length} VENDORS AS TEST`;
        if (confirmation !== expectedConfirmation) {
          return json({ error: `Type ${expectedConfirmation} to confirm.` }, 400);
        }

        if (vendorIds.length > 0) {
          const vendorResponse = await adminClient.from("vendors").select("id, business_id, is_test_data").in("id", vendorIds);
          if (vendorResponse.error) throw vendorResponse.error;
          if ((vendorResponse.data ?? []).length !== vendorIds.length) return json({ error: "One or more selected vendors could not be found." }, 404);
          const response = await adminClient.from("vendors").update({ is_test_data: true }).in("id", vendorIds);
          if (response.error) throw response.error;
          await insertAdminAuditLog({
            action: "admin_test_data_marked",
            actorUserId: user.id,
            adminClient,
            businessId: asNullableString(vendorResponse.data?.[0]?.business_id),
            detail: { count: vendorIds.length, reason, scope: "vendors", vendor_ids: vendorIds },
            entityId: vendorIds[0] ?? null,
            entityType: "test_data",
            summary: "Vendors marked as test data",
          });
          return json({ ok: true, markedCount: vendorIds.length });
        }

        const businessesResponse = await adminClient.from("businesses").select("id, name, email, owner_user_id, is_test_data").in("id", businessIds);
        if (businessesResponse.error) throw businessesResponse.error;
        const authUsers = await listAllAuthUsers(adminClient);
        const authById = new Map(authUsers.map((authUser) => [authUser.id, authUser]));
        const eligible = (businessesResponse.data ?? []).filter((business) => {
          const owner = authById.get(asString(business.owner_user_id));
          const identity = `${asString(business.name)} ${asString(business.email)} ${asString(owner?.email)}`.toLowerCase();
          return business.is_test_data === true || /\b(test|qa|sandbox|playwright|debug)\b/.test(identity) || isClearlyTestAuthUser(owner ?? { id: "" });
        });
        if (eligible.length !== businessIds.length) {
          return json({ error: "Only clearly identified QA/test workspaces can be marked. Live-looking workspaces were rejected." }, 409);
        }

        const eligibleIds = eligible.map((business) => asString(business.id));
        const updates = await Promise.all([
          adminClient.from("businesses").update({ is_test_data: true }).in("id", eligibleIds),
          adminClient.from("customers").update({ is_test_data: true }).in("business_id", eligibleIds),
          adminClient.from("vendors").update({ is_test_data: true }).in("business_id", eligibleIds),
          adminClient.from("invoices").update({ is_test_data: true }).in("business_id", eligibleIds),
          adminClient.from("bills").update({ is_test_data: true }).in("business_id", eligibleIds),
          adminClient.from("payments").update({ is_test_data: true }).in("business_id", eligibleIds),
          adminClient.from("workspace_payouts").update({ is_test_data: true }).in("business_id", eligibleIds),
        ]);
        const failedUpdate = updates.find((response) => response.error);
        if (failedUpdate?.error) throw failedUpdate.error;

        await insertAdminAuditLog({
          action: "admin_test_data_marked",
          actorUserId: user.id,
          adminClient,
          businessId: eligibleIds[0] ?? null,
          detail: { business_ids: eligibleIds, count: eligibleIds.length, reason, scope: "qa_workspace_and_linked_records" },
          entityId: eligibleIds[0] ?? null,
          entityType: "test_data",
          summary: "QA workspace and linked records marked as test data",
        });
        return json({ ok: true, markedCount: eligibleIds.length });
      }

      case "receivables.list":
      case "receivables.export": {
        const businessRows = await buildBusinessRows(adminClient);
        const [invoicesResponse, customersResponse, paymentsResponse] = await Promise.all([
          adminClient.from("invoices").select("id, business_id, customer_id, invoice_number, issue_date, due_date, status, total_amount, amount_paid, balance_due, currency, paid_at, created_at").order("created_at", { ascending: false }),
          adminClient.from("customers").select("id, name, email"),
          adminClient.from("payments").select("id, invoice_id, payment_reference, payment_type, status, gateway, metadata, is_test_data, created_at, paid_on").eq("payment_type", "receivable").order("created_at", { ascending: false }),
        ]);
        if (invoicesResponse.error) throw invoicesResponse.error;
        if (customersResponse.error) throw customersResponse.error;
        if (paymentsResponse.error) throw paymentsResponse.error;

        const businessNameById = new Map(businessRows.map((row) => [row.businessId, row.businessName]));
        const customersById = new Map((customersResponse.data ?? []).map((row) => [asString(row.id), row as Record<string, unknown>]));
        const paymentByInvoiceId = new Map<string, Record<string, unknown>>();
        for (const payment of paymentsResponse.data ?? []) {
          const invoiceId = asString(payment.invoice_id);
          if (invoiceId && !paymentByInvoiceId.has(invoiceId)) {
            paymentByInvoiceId.set(invoiceId, payment as Record<string, unknown>);
          }
        }

        const search = normalizeSearch(payload.search);
        const statusFilter = normalizeSearch(payload.status);
        const dataMode = normalizeSearch(payload.dataMode);
        const rows = (invoicesResponse.data ?? [])
          .map((invoice) => buildAdminReceivableRow({
            businessNameById,
            customer: customersById.get(asString(invoice.customer_id)) ?? null,
            invoice: invoice as Record<string, unknown>,
            payment: paymentByInvoiceId.get(asString(invoice.id)) ?? null,
          }))
          .filter((row) => {
            if (search && !`${row.invoiceNumber} ${row.businessName} ${row.customerName} ${row.paymentReference ?? ""}`.toLowerCase().includes(search)) return false;
            if (statusFilter && statusFilter !== "all" && row.status !== statusFilter) return false;
            if (dataMode === "test" && !row.isTestData) return false;
            if (dataMode === "live" && row.isTestData) return false;
            return true;
          });

        if (requestBody.action === "receivables.export") {
          await insertAdminAuditLog({
            action: "admin_receivables_exported",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: { row_count: rows.length },
            entityId: null,
            entityType: "receivable_export",
            summary: "Receivables exported",
          });
        }

        return json({ rows, total: rows.length });
      }

      case "payments.list":
      case "payments.export": {
        const businessRows = await buildBusinessRows(adminClient);
        const paymentsResponse = await adminClient
          .from("payments")
          .select("id, business_id, payment_reference, payment_type, amount, status, gateway_response, created_at, metadata, is_test_data, bill_id, invoice_id")
          .order("created_at", { ascending: false });

        if (paymentsResponse.error) throw paymentsResponse.error;

        const businessNameById = new Map(businessRows.map((row) => [row.businessId, row.businessName]));
        const payments = (paymentsResponse.data ?? []).map((row) => markInferredPaystackTestData(row as Record<string, unknown>));
        const { billsById, invoicesById } = await loadLinkedPaymentContext(adminClient, payments);
        const rows = payments.map((payment) =>
          buildAdminPaymentRow({
            billsById,
            businessNameById,
            invoicesById,
            payment,
          })
        );
        const currentMonth = monthStamp(new Date().toISOString());
        const completedRows = rows.filter((row) => row.status === "completed");

        if (requestBody.action === "payments.export") {
          await insertAdminAuditLog({
            action: "admin_payments_exported",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: { row_count: rows.length },
            entityId: null,
            entityType: "payment_export",
            summary: "Payments exported",
          });
        }

        return json({
          metrics: {
            failedThisMonth: rows.filter((row) => row.status === "failed" && monthStamp(row.date) === currentMonth).length,
            processedThisMonth: completedRows
              .filter((row) => monthStamp(row.date) === currentMonth)
              .reduce((sum, row) => sum + row.amount, 0),
            totalProcessedAllTime: completedRows.reduce((sum, row) => sum + row.amount, 0),
          },
          rows,
        });
      }

      case "payments.reconcile": {
        const paymentId = asString(payload.paymentId);

        if (!paymentId) {
          return json({ error: "Payment id is required." }, 400);
        }

        const paymentResponse = await adminClient
          .from("payments")
          .select("id, business_id, payment_reference, payment_type, amount, status, gateway_response, created_at, metadata, bill_id, invoice_id, paid_on")
          .eq("id", paymentId)
          .single();

        if (paymentResponse.error) {
          if ("code" in paymentResponse.error && paymentResponse.error.code === "PGRST116") {
            return json({ error: "Payment not found." }, 404);
          }

          throw paymentResponse.error;
        }

        const payment = paymentResponse.data as Record<string, unknown>;
        const businessId = asString(payment.business_id);
        const businessRows = await buildBusinessRows(adminClient);
        const businessNameById = new Map(businessRows.map((row) => [row.businessId, row.businessName]));
        const { billsById, invoicesById } = await loadLinkedPaymentContext(adminClient, [payment]);
        const invoice = invoicesById.get(asString(payment.invoice_id)) ?? null;
        const bill = billsById.get(asString(payment.bill_id)) ?? null;
        const reconciliation = buildPaymentReconciliationSummary({ bill, invoice, payment });
        const checkedAt = new Date().toISOString();
        const paymentMetadata = asRecord(payment.metadata);
        let nextStatus = asString(payment.status);
        let nextGatewayResponse = asNullableString(payment.gateway_response);
        let nextPaidOn = asNullableString(payment.paid_on);
        let resolutionMessage = reconciliation.summary;

        if (invoice) {
          const invoiceStatus = asString(invoice.status);

          if (invoiceStatus === "paid") {
            nextStatus = "completed";
            nextPaidOn = toDateOnly(asNullableString(invoice.paid_at), nextPaidOn, asNullableString(invoice.due_date), asNullableString(invoice.issue_date));
            nextGatewayResponse = "Reconciled from the linked invoice. Invoice is marked paid in Moniger.";
            resolutionMessage = "Payment marked completed from linked invoice status.";
          } else if (invoiceStatus === "cancelled") {
            nextStatus = "failed";
            nextGatewayResponse = "Reconciled from the linked invoice. Invoice was cancelled in Moniger.";
            resolutionMessage = "Payment marked failed because the linked invoice was cancelled.";
          } else if (invoiceStatus === "overdue") {
            nextStatus = "pending";
            nextPaidOn = toDateOnly(nextPaidOn, asNullableString(invoice.due_date), asNullableString(invoice.issue_date));
            nextGatewayResponse = "Invoice is overdue and still unpaid. Pending means the receivable remains open.";
            resolutionMessage = "Payment remains pending because the linked invoice is overdue and still open.";
          } else {
            nextStatus = "pending";
            nextPaidOn = toDateOnly(nextPaidOn, asNullableString(invoice.due_date), asNullableString(invoice.issue_date));
            nextGatewayResponse = "Invoice is still awaiting customer payment.";
            resolutionMessage = "Payment remains pending because the linked invoice is still open.";
          }
        } else if (bill) {
          const billStatus = asString(bill.status);

          if (billStatus === "paid") {
            nextStatus = "completed";
            nextPaidOn = toDateOnly(
              asNullableString(bill.scheduled_payment_date),
              asNullableString(bill.due_date),
              asNullableString(bill.updated_at),
              asNullableString(bill.bill_date),
              nextPaidOn,
            );
            nextGatewayResponse = "Reconciled from the linked bill. Bill is marked paid in Moniger.";
            resolutionMessage = "Payment marked completed from linked bill status.";
          } else if (billStatus === "scheduled") {
            nextStatus = "scheduled";
            nextPaidOn = toDateOnly(
              asNullableString(bill.scheduled_payment_date),
              asNullableString(bill.due_date),
              asNullableString(bill.bill_date),
              nextPaidOn,
            );
            nextGatewayResponse = `Bill remains scheduled for ${nextPaidOn}.`;
            resolutionMessage = "Payment remains scheduled because the linked bill is still scheduled.";
          } else if (billStatus === "overdue") {
            nextStatus = "pending";
            nextPaidOn = toDateOnly(
              asNullableString(bill.scheduled_payment_date),
              asNullableString(bill.due_date),
              asNullableString(bill.bill_date),
              nextPaidOn,
            );
            nextGatewayResponse = "Bill is overdue and still unpaid. Pending means the payable remains open.";
            resolutionMessage = "Payment remains pending because the linked bill is overdue and still open.";
          } else {
            nextGatewayResponse = "Bill returned to an open state while the payment record remained. Manual review is required.";
            resolutionMessage = "Payment could not be auto-resolved because the linked bill is open again.";
          }
        } else {
          nextGatewayResponse = "No linked invoice or bill was found for this payment. Manual review is required.";
          resolutionMessage = "Payment could not be auto-resolved because its linked document is missing.";
        }

        const nextMetadata = {
          ...paymentMetadata,
          admin_reconciliation: {
            checked_at: checkedAt,
            checked_by: user.id,
            previous_status: asString(payment.status),
            resolution: resolutionMessage,
            resolved_status: nextStatus,
            source_status: reconciliation.sourceStatus,
            source_type: reconciliation.sourceType,
          },
          synced_status: reconciliation.sourceStatus ?? paymentMetadata.synced_status ?? null,
        };

        const updateResponse = await adminClient
          .from("payments")
          .update({
            gateway_response: nextGatewayResponse,
            metadata: nextMetadata,
            paid_on: nextPaidOn,
            status: nextStatus,
          })
          .eq("id", paymentId)
          .select("id, business_id, payment_reference, payment_type, amount, status, gateway_response, created_at, metadata, bill_id, invoice_id")
          .single();

        if (updateResponse.error) {
          throw updateResponse.error;
        }

        await insertAdminAuditLog({
          action: "admin_payment_reconciled",
          actorUserId: user.id,
          adminClient,
          businessId,
          detail: {
            next_status: nextStatus,
            payment_id: paymentId,
            payment_reference: asString(payment.payment_reference),
            previous_status: asString(payment.status),
            resolution: resolutionMessage,
            source_status: reconciliation.sourceStatus,
            source_type: reconciliation.sourceType,
          },
          entityId: paymentId,
          entityType: "payment",
          summary: "Payment reconciled from linked source",
        });

        return json({
          message: resolutionMessage,
          ok: true,
          row: buildAdminPaymentRow({
            billsById,
            businessNameById,
            invoicesById,
            payment: updateResponse.data as Record<string, unknown>,
          }),
        });
      }

      case "banks.delete": {
        if (adminAccess.role !== "super_admin") {
          return json({ error: "Only super admins can delete banks." }, 403);
        }

        const bankId = asString(payload.bankId);
        if (!bankId) return json({ error: "A bank is required." }, 400);

        const bankResponse = await adminClient.from("banks").select("id, name").eq("id", bankId).maybeSingle();
        if (bankResponse.error) throw bankResponse.error;
        if (!bankResponse.data) return json({ error: "Bank not found." }, 404);

        const [vendorsResponse, payoutAccountsResponse, payoutsResponse] = await Promise.all([
          adminClient.from("vendors").select("id", { count: "exact", head: true }).eq("bank_id", bankId),
          adminClient.from("business_payout_accounts").select("business_id", { count: "exact", head: true }).eq("bank_id", bankId),
          adminClient.from("workspace_payouts").select("id", { count: "exact", head: true }).eq("vendor_bank_id", bankId),
        ]);
        if (vendorsResponse.error) throw vendorsResponse.error;
        if (payoutAccountsResponse.error) throw payoutAccountsResponse.error;
        if (payoutsResponse.error) throw payoutsResponse.error;

        const referenceCount = (vendorsResponse.count ?? 0) + (payoutAccountsResponse.count ?? 0) + (payoutsResponse.count ?? 0);
        const deleteResponse = await adminClient.from("banks").delete().eq("id", bankId);
        if (deleteResponse.error) throw deleteResponse.error;

        await insertAdminAuditLog({
          action: "admin_bank_deleted",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: { bank_id: bankId, bank_name: bankResponse.data.name, cleared_reference_count: referenceCount },
          entityId: bankId,
          entityType: "bank",
          summary: `Bank ${bankResponse.data.name} removed`,
        });

        return json({ clearedReferenceCount: referenceCount, deleted: true, bankName: bankResponse.data.name });
      }

      case "testData.preview":
      case "testData.delete": {
        if (!canManageTestData(adminAccess.role)) {
          return json({ error: "Only super admins can manage test data." }, 403);
        }

        const resource = asString(payload.resource);
        if (!["payments", "payouts", "other", "all"].includes(resource)) {
          return json({ error: "Choose payments, payouts, other, or all test data." }, 400);
        }

        const includePayments = resource !== "payouts" && resource !== "other";
        const includePayouts = resource !== "payments" && resource !== "other";
        const includeOther = resource === "other" || resource === "all";
        const [paymentsResponse, payoutsResponse, customersResponse, vendorsResponse, invoicesResponse, billsResponse, checkoutSessionsResponse, contentResponse, announcementsResponse, signupAlertsResponse] = await Promise.all([
          includePayments ? adminClient.from("payments").select("id, payment_reference, status, amount, created_at, is_test_data, metadata, gateway, invoice_id, bill_id").limit(501) : Promise.resolve({ data: [], error: null }),
          includePayouts ? adminClient.from("workspace_payouts").select("id, status, amount, created_at, is_test_data, provider_metadata, bill_id, vendor_id").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("customers").select("id, name, created_at, is_test_data").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("vendors").select("id, business_name, created_at, is_test_data").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("invoices").select("id, invoice_number, created_at, is_test_data").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("bills").select("id, bill_number, created_at, is_test_data").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("subscription_checkout_sessions").select("reference, status, created_at, is_test_data").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("content_items").select("id, title, created_at, is_test_data").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("announcements").select("id, title, created_at, is_test_data").limit(501) : Promise.resolve({ data: [], error: null }),
          includeOther ? adminClient.from("signup_alert_events").select("id, email, environment, created_at").in("environment", ["test", "sandbox"]).limit(501) : Promise.resolve({ data: [], error: null }),
        ]);
        for (const response of [paymentsResponse, payoutsResponse, customersResponse, vendorsResponse, invoicesResponse, billsResponse, checkoutSessionsResponse, contentResponse, announcementsResponse, signupAlertsResponse]) {
          if (response.error) throw response.error;
        }

        const requestedRecordId = asString(payload.recordId);
        const requestedRecordIds = Array.isArray(payload.recordIds)
          ? payload.recordIds.map((value) => asString(value)).filter(Boolean)
          : [];
        const matchesRequestedRecord = (row: Record<string, unknown>) =>
          (!requestedRecordId && requestedRecordIds.length === 0) ||
          asString(row.id) === requestedRecordId ||
          asString(row.reference) === requestedRecordId ||
          requestedRecordIds.includes(asString(row.id));
        const markedPaymentRows = (paymentsResponse.data ?? [])
          .map((row) => markInferredPaystackTestData(asRecord(row)))
          .filter(matchesRequestedRecord)
          .filter(isMarkedTestData);
        const paymentRows = markedPaymentRows.filter((row) => isSafeToDeletePayment(row) && !asString(row.invoice_id) && !asString(row.bill_id));
        const candidateReceivableInvoiceIds = [...new Set(markedPaymentRows.map((row) => asString(row.invoice_id)).filter(Boolean))];
        const allReceivablePaymentsResponse = resource === "all" && candidateReceivableInvoiceIds.length > 0
          ? await adminClient.from("payments").select("id, invoice_id, gateway, metadata, is_test_data").in("invoice_id", candidateReceivableInvoiceIds)
          : { data: [], error: null };
        if (allReceivablePaymentsResponse.error) throw allReceivablePaymentsResponse.error;
        const allReceivablePayments = allReceivablePaymentsResponse.data ?? [];
        const safeReceivableInvoiceIds = new Set(candidateReceivableInvoiceIds.filter((invoiceId) => {
          const linkedPayments = allReceivablePayments.filter((payment) => asString(payment.invoice_id) === invoiceId);
          return linkedPayments.length > 0 && linkedPayments.every((payment) => isSafeToDeletePayment(asRecord(payment)));
        }));
        const linkedReceivableRows = resource === "all"
          ? markedPaymentRows.filter((row) => isSafeToDeletePayment(row) && safeReceivableInvoiceIds.has(asString(row.invoice_id)))
          : [];
        const blockedPaymentRows = markedPaymentRows.filter((row) => !paymentRows.includes(row));
        const payoutRows = (payoutsResponse.data ?? [])
          .map((row) => asRecord(row))
          .filter(matchesRequestedRecord)
          .filter(isMarkedTestData);
        const markedCustomers = (customersResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord).filter(isMarkedTestData);
        const markedVendors = (vendorsResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord).filter(isMarkedTestData);
        const markedInvoices = (invoicesResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord).filter(isMarkedTestData);
        const markedBills = (billsResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord).filter(isMarkedTestData);
        const markedCheckoutSessions = (checkoutSessionsResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord).filter(isMarkedTestData);
        const markedContent = (contentResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord).filter(isMarkedTestData);
        const markedAnnouncements = (announcementsResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord).filter(isMarkedTestData);
        const markedSignupAlerts = (signupAlertsResponse.data ?? []).map((row) => asRecord(row)).filter(matchesRequestedRecord);
        const [authUsers, ownedBusinessesResponse] = includeOther
          ? await Promise.all([
            listAllAuthUsers(adminClient),
            adminClient.from("businesses").select("id, owner_user_id, is_test_data"),
          ])
          : [[], { data: [], error: null }];
        if (ownedBusinessesResponse.error) throw ownedBusinessesResponse.error;
        const testAuthUsers = (authUsers as AuthUserRecord[]).filter((authUser) => {
          return authUser.id !== user.id && isClearlyTestAuthUser(authUser);
        });
        const ownedBusinessesByUserId = new Map<string, Array<Record<string, unknown>>>();
        for (const business of ownedBusinessesResponse.data ?? []) {
          const ownerUserId = asString(business.owner_user_id);
          const existing = ownedBusinessesByUserId.get(ownerUserId) ?? [];
          existing.push(asRecord(business));
          ownedBusinessesByUserId.set(ownerUserId, existing);
        }
        const deletableTestUsers = testAuthUsers.filter((authUser) => {
          const ownedBusinesses = ownedBusinessesByUserId.get(authUser.id) ?? [];
          return ownedBusinesses.every((business) => business.is_test_data === true);
        });
        const deletableTestBusinessIds = [...new Set(deletableTestUsers.flatMap((authUser) => (ownedBusinessesByUserId.get(authUser.id) ?? []).map((business) => asString(business.id)).filter(Boolean)))];

        const markedInvoiceIds = new Set(markedInvoices.map((row) => asString(row.id)).filter(Boolean));
        const markedBillIds = new Set(markedBills.map((row) => asString(row.id)).filter(Boolean));
        const invoicePaymentRowsResponse = markedInvoices.length > 0
          ? await adminClient.from("payments").select("id, invoice_id, gateway, metadata, is_test_data").in("invoice_id", [...markedInvoiceIds])
          : { data: [], error: null };
        const billPaymentRowsResponse = markedBills.length > 0
          ? await adminClient.from("payments").select("id, bill_id, gateway, metadata, is_test_data").in("bill_id", [...markedBillIds])
          : { data: [], error: null };
        const billPayoutRowsResponse = markedBills.length > 0
          ? await adminClient.from("workspace_payouts").select("id, bill_id, status, is_test_data, provider_metadata").in("bill_id", [...markedBillIds])
          : { data: [], error: null };
        if (invoicePaymentRowsResponse.error) throw invoicePaymentRowsResponse.error;
        if (billPaymentRowsResponse.error) throw billPaymentRowsResponse.error;
        if (billPayoutRowsResponse.error) throw billPayoutRowsResponse.error;
        const invoicePaymentRows = invoicePaymentRowsResponse.data ?? [];
        const billPaymentRows = billPaymentRowsResponse.data ?? [];
        const billPayoutRows = billPayoutRowsResponse.data ?? [];
        const deletableInvoices = markedInvoices.filter((invoice) => {
          const linked = invoicePaymentRows.filter((payment) => asString(payment.invoice_id) === asString(invoice.id));
          return linked.every((payment) => isSafeToDeletePayment(asRecord(payment)));
        });
        const deletableBills = markedBills.filter((bill) => {
          const payments = billPaymentRows.filter((payment) => asString(payment.bill_id) === asString(bill.id));
          const payouts = billPayoutRows.filter((payout) => asString(payout.bill_id) === asString(bill.id));
          return payments.every((payment) => isSafeToDeletePayment(asRecord(payment))) && payouts.every((payout) => isMarkedTestData(asRecord(payout)) && isSafeToDeletePayout(payout.status));
        });
        const invoiceIdsForCleanup = deletableInvoices.map((row) => asString(row.id)).filter(Boolean);
        const billIdsForCleanup = deletableBills.map((row) => asString(row.id)).filter(Boolean);
        const paymentIdsForCleanup = [
          ...invoicePaymentRows.filter((row) => invoiceIdsForCleanup.includes(asString(row.invoice_id))).map((row) => asString(row.id)),
          ...billPaymentRows.filter((row) => billIdsForCleanup.includes(asString(row.bill_id))).map((row) => asString(row.id)),
        ].filter(Boolean);
        const payoutIdsForCleanup = billPayoutRows.filter((row) => billIdsForCleanup.includes(asString(row.bill_id))).map((row) => asString(row.id)).filter(Boolean);
        const customerIds = markedCustomers.map((row) => asString(row.id)).filter(Boolean);
        const vendorIds = markedVendors.map((row) => asString(row.id)).filter(Boolean);
        const customersWithInvoicesResponse = customerIds.length > 0 ? await adminClient.from("invoices").select("customer_id").in("customer_id", customerIds) : { data: [], error: null };
        const vendorsWithBillsResponse = vendorIds.length > 0 ? await adminClient.from("bills").select("vendor_id").in("vendor_id", vendorIds) : { data: [], error: null };
        if (customersWithInvoicesResponse.error) throw customersWithInvoicesResponse.error;
        if (vendorsWithBillsResponse.error) throw vendorsWithBillsResponse.error;
        const customersWithInvoices = new Set(customersWithInvoicesResponse.data?.map((row) => asString(row.customer_id)) ?? []);
        const vendorsWithBills = new Set(vendorsWithBillsResponse.data?.map((row) => asString(row.vendor_id)) ?? []);
        const deletableCustomers = markedCustomers.filter((row) => !customersWithInvoices.has(asString(row.id)));
        const deletableVendors = markedVendors.filter((row) => !vendorsWithBills.has(asString(row.id)));
        const deletableCheckoutSessions = markedCheckoutSessions.filter((row) => ["initialized", "failed", "cancelled", "expired"].includes(asString(row.status)));
        const blockedOtherCount = markedCustomers.length - deletableCustomers.length + markedVendors.length - deletableVendors.length + markedInvoices.length - deletableInvoices.length + markedBills.length - deletableBills.length + markedCheckoutSessions.filter((row) => !deletableCheckoutSessions.includes(row)).length + testAuthUsers.length - deletableTestUsers.length;
        try {
          validateTestDataDeletionBatch(paymentRows.length);
          validateTestDataDeletionBatch(payoutRows.length);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "Test data cleanup batch is too large." }, 409);
        }
        const deletablePayoutRows = payoutRows.filter((row) => isSafeToDeletePayout(row.status));
        const blockedPayoutRows = payoutRows.filter((row) => !deletablePayoutRows.includes(row));
        const invoiceIds = Array.from(new Set(linkedReceivableRows.map((row) => asString(row.invoice_id)).filter(Boolean)));
        const confirmationCount = paymentRows.length + linkedReceivableRows.length + deletablePayoutRows.length + invoiceIds.length;
        const paymentIds = [...new Set([
          ...paymentRows,
          ...linkedReceivableRows,
          ...invoicePaymentRows.filter((row) => invoiceIdsForCleanup.includes(asString(row.invoice_id))),
          ...billPaymentRows.filter((row) => billIdsForCleanup.includes(asString(row.bill_id))),
        ].map((row) => asString(row.id)).filter(Boolean))];
        const payoutIds = [...new Set([
          ...deletablePayoutRows,
          ...billPayoutRows.filter((row) => billIdsForCleanup.includes(asString(row.bill_id))),
        ].map((row) => asString(row.id)).filter(Boolean))];
        const cleanupInvoiceIds = [...new Set([...invoiceIds, ...invoiceIdsForCleanup])];
        const cleanupBillIds = billIdsForCleanup;
        const cleanupCustomerIds = deletableCustomers.map((row) => asString(row.id)).filter(Boolean);
        const cleanupVendorIds = deletableVendors.map((row) => asString(row.id)).filter(Boolean);
        const cleanupCheckoutReferences = deletableCheckoutSessions.map((row) => asString(row.reference)).filter(Boolean);
        const cleanupContentIds = markedContent.map((row) => asString(row.id)).filter(Boolean);
        const cleanupAnnouncementIds = markedAnnouncements.map((row) => asString(row.id)).filter(Boolean);
        const cleanupSignupAlertIds = markedSignupAlerts.map((row) => asString(row.id)).filter(Boolean);
        const cleanupBusinessIds = deletableTestBusinessIds;
        const cleanupUserIds = deletableTestUsers.map((authUser) => authUser.id);
        const totalDeletionCount = paymentIds.length + payoutIds.length + cleanupInvoiceIds.length + cleanupBillIds.length + cleanupCustomerIds.length + cleanupVendorIds.length + cleanupCheckoutReferences.length + cleanupContentIds.length + cleanupAnnouncementIds.length + cleanupSignupAlertIds.length + cleanupBusinessIds.length + cleanupUserIds.length;

        if (requestBody.action === "testData.preview") {
          return json({
            payments: markedPaymentRows,
            payouts: payoutRows,
            deletable: { payments: paymentRows.length, payouts: deletablePayoutRows.length, receivables: linkedReceivableRows.length },
            confirmationCount: totalDeletionCount,
            other: {
              announcements: markedAnnouncements.length,
              bills: deletableBills.length,
              checkoutSessions: deletableCheckoutSessions.length,
              content: markedContent.length,
              customers: deletableCustomers.length,
              invoices: deletableInvoices.length,
              signupAlerts: markedSignupAlerts.length,
              vendors: deletableVendors.length,
              businesses: cleanupBusinessIds.length,
              users: cleanupUserIds.length,
              blocked: blockedOtherCount,
            },
            blocked: {
              payments: blockedPaymentRows.map((row) => ({
                id: asString(row.id),
                reason: asString(row.invoice_id) || asString(row.bill_id) ? "linked_financial_record" : "provider_state_not_proven_test",
              })),
              payouts: blockedPayoutRows.map((row) => ({ id: asString(row.id), status: asString(row.status) })),
            },
          });
        }

        if (asString(payload.confirmation) !== "DELETE TEST DATA") {
          return json({ error: "Type DELETE TEST DATA to confirm cleanup." }, 400);
        }

        const reason = asString(payload.reason).trim();
        if (reason.length < 10) {
          return json({ error: "Provide a cleanup reason with at least 10 characters." }, 400);
        }

        if (totalDeletionCount > 1 && asString(payload.bulkConfirmation).trim().toUpperCase() !== buildBulkTestDataConfirmation(totalDeletionCount)) {
          return json({ error: `Type ${buildBulkTestDataConfirmation(totalDeletionCount)} to confirm bulk cleanup.` }, 400);
        }
        const manifestResponse = await adminClient.from("admin_test_data_deletion_manifests").insert({
          actor_user_id: user.id,
          blocked_payouts: blockedPayoutRows.map((row) => ({ id: asString(row.id), status: asString(row.status) })),
          payment_ids: paymentIds,
          payout_ids: payoutIds,
          deleted_records: {
            announcements: cleanupAnnouncementIds,
            bills: cleanupBillIds,
            businesses: cleanupBusinessIds,
            checkout_sessions: cleanupCheckoutReferences,
            content: cleanupContentIds,
            customers: cleanupCustomerIds,
            invoices: cleanupInvoiceIds,
            signup_alerts: cleanupSignupAlertIds,
            users: cleanupUserIds,
            vendors: cleanupVendorIds,
          },
          reason,
          resource,
        }).select("id").single();
        if (manifestResponse.error) throw manifestResponse.error;
        const manifestId = asString(manifestResponse.data?.id);

        if (paymentIds.length > 0) {
          const response = await adminClient.from("payments").delete().in("id", paymentIds);
          if (response.error) {
            await adminClient.from("admin_test_data_deletion_manifests").update({ status: "failed", failure_reason: response.error.message }).eq("id", manifestId);
            throw response.error;
          }
        }
        if (payoutIds.length > 0) {
          const response = await adminClient.from("workspace_payouts").delete().in("id", payoutIds);
          if (response.error) {
            await adminClient.from("admin_test_data_deletion_manifests").update({ status: "failed", failure_reason: response.error.message }).eq("id", manifestId);
            throw response.error;
          }
        }
        if (cleanupInvoiceIds.length > 0) {
          const response = await adminClient.from("invoices").delete().in("id", cleanupInvoiceIds);
          if (response.error) {
            await adminClient.from("admin_test_data_deletion_manifests").update({ status: "failed", failure_reason: response.error.message }).eq("id", manifestId);
            throw response.error;
          }
        }
        if (cleanupBillIds.length > 0) {
          const response = await adminClient.from("bills").delete().in("id", cleanupBillIds);
          if (response.error) throw response.error;
        }
        if (cleanupCustomerIds.length > 0) {
          const response = await adminClient.from("customers").delete().in("id", cleanupCustomerIds);
          if (response.error) throw response.error;
        }
        if (cleanupVendorIds.length > 0) {
          const response = await adminClient.from("vendors").delete().in("id", cleanupVendorIds);
          if (response.error) throw response.error;
        }
        if (cleanupCheckoutReferences.length > 0) {
          const response = await adminClient.from("subscription_checkout_sessions").delete().in("reference", cleanupCheckoutReferences);
          if (response.error) throw response.error;
        }
        if (cleanupContentIds.length > 0) {
          const response = await adminClient.from("content_items").delete().in("id", cleanupContentIds);
          if (response.error) throw response.error;
        }
        if (cleanupAnnouncementIds.length > 0) {
          const response = await adminClient.from("announcements").delete().in("id", cleanupAnnouncementIds);
          if (response.error) throw response.error;
        }
        if (cleanupSignupAlertIds.length > 0) {
          const response = await adminClient.from("signup_alert_events").delete().in("id", cleanupSignupAlertIds);
          if (response.error) throw response.error;
        }
        if (cleanupBusinessIds.length > 0) {
          const response = await adminClient.from("businesses").delete().in("id", cleanupBusinessIds);
          if (response.error) throw response.error;
        }
        for (const cleanupUserId of cleanupUserIds) {
          const response = await adminClient.auth.admin.deleteUser(cleanupUserId);
          if (response.error) throw response.error;
        }

        const manifestUpdate = await adminClient.from("admin_test_data_deletion_manifests").update({
          completed_at: new Date().toISOString(),
          status: "completed",
        }).eq("id", manifestId);
        if (manifestUpdate.error) throw manifestUpdate.error;

        const [remainingPayments, remainingPayouts] = await Promise.all([
          paymentIds.length > 0 ? adminClient.from("payments").select("id").in("id", paymentIds) : Promise.resolve({ data: [], error: null }),
          payoutIds.length > 0 ? adminClient.from("workspace_payouts").select("id").in("id", payoutIds) : Promise.resolve({ data: [], error: null }),
        ]);
        if (remainingPayments.error) throw remainingPayments.error;
        if (remainingPayouts.error) throw remainingPayouts.error;
        const remainingInvoices = cleanupInvoiceIds.length > 0 ? await adminClient.from("invoices").select("id").in("id", cleanupInvoiceIds) : { data: [], error: null };
        if (remainingInvoices.error) throw remainingInvoices.error;
        if ((remainingPayments.data?.length ?? 0) > 0 || (remainingPayouts.data?.length ?? 0) > 0 || (remainingInvoices.data?.length ?? 0) > 0) {
          await adminClient.from("admin_test_data_deletion_manifests").update({
            failure_reason: "Post-delete reconciliation found records that remain.",
            status: "failed",
          }).eq("id", manifestId);
          return json({ error: "Cleanup did not reconcile completely; review the deletion manifest." }, 409);
        }

        await insertAdminAuditLog({
          action: "admin_test_data_deleted",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: { deleted_records: { announcements: cleanupAnnouncementIds.length, bills: cleanupBillIds.length, businesses: cleanupBusinessIds.length, checkout_sessions: cleanupCheckoutReferences.length, content: cleanupContentIds.length, customers: cleanupCustomerIds.length, invoices: cleanupInvoiceIds.length, payments: paymentIds.length, payouts: payoutIds.length, signup_alerts: cleanupSignupAlertIds.length, users: cleanupUserIds.length, vendors: cleanupVendorIds.length }, manifest_id: manifestId, blocked_payout_count: blockedPayoutRows.length, reason, resource },
          entityId: null,
          entityType: "test_data_cleanup",
          summary: "Marked test data deleted",
        });

        return json({
          ok: true,
          deleted: { announcements: cleanupAnnouncementIds.length, bills: cleanupBillIds.length, businesses: cleanupBusinessIds.length, checkoutSessions: cleanupCheckoutReferences.length, content: cleanupContentIds.length, customers: cleanupCustomerIds.length, invoices: cleanupInvoiceIds.length, payments: paymentIds.length, payouts: payoutIds.length, signupAlerts: cleanupSignupAlertIds.length, users: cleanupUserIds.length, vendors: cleanupVendorIds.length },
          blocked: {
            payments: blockedPaymentRows.map((row) => ({
              id: asString(row.id),
              reason: asString(row.invoice_id) || asString(row.bill_id) ? "linked_financial_record" : "provider_state_not_proven_test",
            })),
            payouts: blockedPayoutRows.map((row) => ({ id: asString(row.id), status: asString(row.status) })),
          },
        });
      }

      case "testData.receivables.delete": {
        if (!canManageTestData(adminAccess.role)) {
          return json({ error: "Only super admins can manage test data." }, 403);
        }

        const recordIds = Array.isArray(payload.recordIds)
          ? payload.recordIds.map((value) => asString(value)).filter(Boolean)
          : [];
        if (recordIds.length === 0) return json({ error: "Select at least one receivable." }, 400);
        const reason = asString(payload.reason).trim();
        if (reason.length < 10) return json({ error: "Provide a cleanup reason with at least 10 characters." }, 400);
        if (recordIds.length > 1 && asString(payload.bulkConfirmation).trim().toUpperCase() !== buildBulkTestDataConfirmation(recordIds.length)) {
          return json({ error: `Type ${buildBulkTestDataConfirmation(recordIds.length)} to confirm bulk cleanup.` }, 400);
        }

        const invoicesResponse = await adminClient.from("invoices").select("id, invoice_number, business_id").in("id", recordIds);
        if (invoicesResponse.error) throw invoicesResponse.error;
        const invoiceIds = (invoicesResponse.data ?? []).map((row) => asString(row.id)).filter(Boolean);
        const paymentsResponse = invoiceIds.length > 0
          ? await adminClient.from("payments").select("id, invoice_id, payment_reference, is_test_data, metadata, gateway, status").in("invoice_id", invoiceIds).eq("payment_type", "receivable")
          : { data: [], error: null };
        if (paymentsResponse.error) throw paymentsResponse.error;

        const paymentsByInvoice = new Map<string, Array<Record<string, unknown>>>();
        for (const row of paymentsResponse.data ?? []) {
          const invoiceId = asString(row.invoice_id);
          const existing = paymentsByInvoice.get(invoiceId) ?? [];
          existing.push(row as Record<string, unknown>);
          paymentsByInvoice.set(invoiceId, existing);
        }
        const eligibleInvoices = (invoicesResponse.data ?? []).filter((invoice) => {
          const linkedPayments = paymentsByInvoice.get(asString(invoice.id)) ?? [];
          return linkedPayments.length > 0 && linkedPayments.every((payment) => isSafeToDeletePayment(payment));
        });
        if (eligibleInvoices.length !== recordIds.length) {
          return json({ error: "Only receivables linked exclusively to marked test payments can be deleted." }, 409);
        }

        const eligibleInvoiceIds = eligibleInvoices.map((invoice) => asString(invoice.id));
        const paymentIds = eligibleInvoiceIds.flatMap((invoiceId) => (paymentsByInvoice.get(invoiceId) ?? []).map((payment) => asString(payment.id)).filter(Boolean));
        const manifestResponse = await adminClient.from("admin_test_data_deletion_manifests").insert({
          actor_user_id: user.id,
          blocked_payouts: [],
          payment_ids: paymentIds,
          payout_ids: [],
          reason,
          resource: "receivables",
        }).select("id").single();
        if (manifestResponse.error) throw manifestResponse.error;
        const manifestId = asString(manifestResponse.data?.id);

        if (paymentIds.length > 0) {
          const paymentDelete = await adminClient.from("payments").delete().in("id", paymentIds);
          if (paymentDelete.error) throw paymentDelete.error;
        }
        const invoiceDelete = await adminClient.from("invoices").delete().in("id", eligibleInvoiceIds);
        if (invoiceDelete.error) throw invoiceDelete.error;
        await adminClient.from("admin_test_data_deletion_manifests").update({ completed_at: new Date().toISOString(), status: "completed" }).eq("id", manifestId);
        await insertAdminAuditLog({
          action: "admin_test_data_deleted",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: { invoice_count: eligibleInvoiceIds.length, manifest_id: manifestId, payment_count: paymentIds.length, reason, resource: "receivables" },
          entityId: null,
          entityType: "test_data_cleanup",
          summary: "Marked test receivables deleted",
        });
        return json({ deleted: { invoices: eligibleInvoiceIds.length, payments: paymentIds.length }, ok: true });
      }

      case "payouts.list":
      case "payouts.export": {
        const businessRows = await buildBusinessRows(adminClient);
        const payoutsResponse = await adminClient
          .from("workspace_payouts")
          .select(
            `
              id,
              business_id,
              amount,
              currency,
              status,
              failure_reason,
              provider_reference,
              provider_transfer_code,
              submitted_at,
              completed_at,
              failed_at,
              reversed_at,
              cancelled_at,
              created_at,
              scheduled_for,
              last_attempt_at,
              next_retry_at,
              retry_count,
              is_test_data,
              provider_metadata,
              bill:bills (
                bill_number
              ),
              vendor:vendors (
                business_name
              ),
              bank:banks (
                name,
                bank_code
              )
            `,
          )
          .order("created_at", { ascending: false });

        if (payoutsResponse.error) throw payoutsResponse.error;

        const businessNameById = new Map(businessRows.map((row) => [row.businessId, row.businessName]));
        const rows = (payoutsResponse.data ?? []).map((row) =>
          buildAdminPayoutRow({
            businessNameById,
            payout: row as Record<string, unknown>,
          }),
        );
        const currentMonth = monthStamp(new Date().toISOString());

        if (requestBody.action === "payouts.export") {
          await insertAdminAuditLog({
            action: "admin_payouts_exported",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: { row_count: rows.length },
            entityId: null,
            entityType: "payout_export",
            summary: "Payouts exported",
          });
        }

        return json({
          metrics: {
            completedThisMonth: rows.filter((row) => row.status === "completed" && monthStamp(row.completedAt ?? row.createdAt) === currentMonth).length,
            failedThisMonth: rows.filter((row) => row.status === "failed" && monthStamp(row.failedAt ?? row.createdAt) === currentMonth).length,
            reservedTotal: rows
              .filter((row) => ["reserved", "submitted", "processing"].includes(row.status))
              .reduce((sum, row) => sum + row.amount, 0),
            totalCount: rows.length,
            totalValue: rows.reduce((sum, row) => sum + row.amount, 0),
          },
          rows,
        });
      }

      case "content.list": {
        const contentType = asString(payload.contentType);
        if (contentType !== "help_article" && contentType !== "changelog") {
          return json({ error: "Unsupported content type." }, 400);
        }

        const response = await adminClient.from("content_items").select("*").eq("content_type", contentType).eq("locale", "en").order("sort_order", { ascending: true }).order("created_at", { ascending: false });
        if (response.error) throw response.error;

        return json({
          items: (response.data ?? []).map((row) => ({
            body: asString(row.body),
            category: asNullableString(row.category),
            changes: Array.isArray(row.changes) ? row.changes : [],
            contentType: asString(row.content_type),
            excerpt: asNullableString(row.excerpt),
            id: asString(row.id),
            published: Boolean(row.published),
            releaseDate: asNullableString(row.release_date),
            relatedHelpSlugs: Array.isArray(row.related_help_slugs) ? row.related_help_slugs.filter((slug): slug is string => typeof slug === "string") : [],
            slug: asString(row.slug),
            sortOrder: Number(row.sort_order ?? 0),
            tag: asNullableString(row.tag),
            title: asString(row.title),
            version: asNullableString(row.version),
          })),
        });
      }

      case "content.save": {
        const contentType = asString(payload.contentType);
        if (contentType !== "help_article" && contentType !== "changelog") {
          return json({ error: "Unsupported content type." }, 400);
        }

        const contentId = asNullableString(payload.id);
        const published = Boolean(payload.published);
        const changes = Array.isArray(payload.changes)
          ? payload.changes.filter((change): change is Record<string, unknown> => Boolean(change && typeof change === "object"))
          : [];
        const relatedHelpSlugs = Array.isArray(payload.relatedHelpSlugs)
          ? payload.relatedHelpSlugs.filter((slug): slug is string => typeof slug === "string" && Boolean(slug.trim())).map((slug) => slug.trim().toLowerCase())
          : [];
        const contentPayload = {
          body: asString(payload.body),
          category: asNullableString(payload.category),
          changes,
          content_type: contentType,
          excerpt: asNullableString(payload.excerpt),
          locale: "en",
          published,
          published_at: published ? new Date().toISOString() : null,
          release_date: asNullableString(payload.releaseDate),
          related_help_slugs: contentType === "changelog" ? relatedHelpSlugs : [],
          slug: asString(payload.slug).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || crypto.randomUUID(),
          sort_order: Math.round(asNumber(payload.sortOrder)),
          tag: asNullableString(payload.tag),
          title: asString(payload.title),
          updated_by: user.id,
          version: asNullableString(payload.version),
        };
        if (!contentPayload.title) return json({ error: "A title is required." }, 400);

        const response = contentId
          ? await adminClient.from("content_items").update(contentPayload).eq("id", contentId).select("id").single()
          : await adminClient.from("content_items").insert({ ...contentPayload, created_by: user.id }).select("id").single();
        if (response.error) throw response.error;

        await insertAdminAuditLog({
          action: published ? "admin_content_published" : "admin_content_saved",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: { content_id: asString(response.data.id), content_type: contentType, published },
          entityId: asString(response.data.id),
          entityType: "content_item",
          summary: published ? "Public content published" : "Public content saved",
        });
        return json({ id: asString(response.data.id), ok: true });
      }

      case "content.delete": {
        const contentId = asString(payload.id);
        if (!contentId) return json({ error: "Content id is required." }, 400);
        const response = await adminClient.from("content_items").delete().eq("id", contentId);
        if (response.error) throw response.error;
        await insertAdminAuditLog({
          action: "admin_content_deleted",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: { content_id: contentId },
          entityId: contentId,
          entityType: "content_item",
          summary: "Public content deleted",
        });
        return json({ ok: true });
      }

      case "signupAlerts.list": {
        const response = await adminClient
          .from("signup_alert_events")
          .select("id, email, full_name, business_name, plan, signup_status, environment, delivery_status, provider_message_id, failure_reason, created_at, delivered_at")
          .order("created_at", { ascending: false })
          .limit(100);

        if (response.error) throw response.error;

        return json({
          rows: (response.data ?? []).map((row) => ({
            businessName: asNullableString(row.business_name),
            createdAt: asString(row.created_at),
            deliveredAt: asNullableString(row.delivered_at),
            deliveryStatus: asString(row.delivery_status),
            email: asString(row.email),
            environment: asString(row.environment),
            failureReason: asNullableString(row.failure_reason),
            fullName: asNullableString(row.full_name),
            id: asString(row.id),
            plan: asString(row.plan),
            providerMessageId: asNullableString(row.provider_message_id),
            signupStatus: asString(row.signup_status),
          })),
        });
      }

      case "announcements.list": {
        const announcementsResponse = await adminClient
          .from("announcements")
          .select("*")
          .order("created_at", { ascending: false });

        if (announcementsResponse.error) throw announcementsResponse.error;

        return json({
          rows: (announcementsResponse.data ?? []).map((row) => ({
            announcementId: asString(row.id),
            body: asString(row.body),
            createdAt: asString(row.created_at),
            expiresAt: asNullableString(row.expires_at),
            publishedAt: asNullableString(row.published_at),
            status: getAnnouncementStatus({
              expiresAt: asNullableString(row.expires_at),
              publishedAt: asNullableString(row.published_at),
            }),
            target: asString(row.target),
            title: asString(row.title),
            type: asString(row.type),
          })),
        });
      }

      case "announcements.save": {
        const announcementId = asNullableString(payload.announcementId);
        const publishNow = Boolean(payload.publishNow);
        const announcementPayload = {
          body: asString(payload.body),
          created_by: user.id,
          expires_at: asNullableString(payload.expiresAt),
          published_at: publishNow ? new Date().toISOString() : asNullableString(payload.publishedAt),
          target: asString(payload.target) || "all",
          target_filters: asRecord(payload.targetFilters),
          title: asString(payload.title),
          type: asString(payload.type) || "info",
        };

        const response = announcementId
          ? await adminClient.from("announcements").update(announcementPayload).eq("id", announcementId).select("*").single()
          : await adminClient.from("announcements").insert(announcementPayload).select("*").single();

        if (response.error) {
          throw response.error;
        }

        await recordAnnouncementNotifications({
          adminClient,
          announcement: {
            body: asString(response.data.body),
            id: asString(response.data.id),
            published_at: asNullableString(response.data.published_at),
            target: asString(response.data.target),
            target_filters: asRecord(response.data.target_filters),
            title: asString(response.data.title),
          },
        });

        await insertAdminAuditLog({
          action: announcementPayload.published_at ? "admin_announcement_published" : "admin_announcement_saved",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: {
            announcement_id: asString(response.data.id),
            target: announcementPayload.target,
          },
          entityId: asString(response.data.id),
          entityType: "announcement",
          summary: announcementPayload.published_at ? "Announcement published" : "Announcement saved",
        });

        return json({
          announcementId: asString(response.data.id),
          ok: true,
        });
      }

      case "announcements.delete": {
        const announcementId = asString(payload.announcementId);
        await adminClient.from("announcements").delete().eq("id", announcementId);
        await insertAdminAuditLog({
          action: "admin_announcement_deleted",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: { announcement_id: announcementId },
          entityId: announcementId,
          entityType: "announcement",
          summary: "Announcement deleted",
        });

        return json({ ok: true });
      }

      case "announcements.duplicate": {
        const announcementId = asString(payload.announcementId);
        const sourceResponse = await adminClient.from("announcements").select("*").eq("id", announcementId).single();
        if (sourceResponse.error) throw sourceResponse.error;

        const duplicateResponse = await adminClient.from("announcements").insert({
          body: sourceResponse.data.body,
          created_by: user.id,
          target: sourceResponse.data.target,
          target_filters: sourceResponse.data.target_filters,
          title: `${sourceResponse.data.title} (Copy)`,
          type: sourceResponse.data.type,
        }).select("*").single();

        if (duplicateResponse.error) throw duplicateResponse.error;

        await insertAdminAuditLog({
          action: "admin_announcement_duplicated",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: {
            source_announcement_id: announcementId,
            target_announcement_id: asString(duplicateResponse.data.id),
          },
          entityId: asString(duplicateResponse.data.id),
          entityType: "announcement",
          summary: "Announcement duplicated",
        });

        return json({
          announcementId: asString(duplicateResponse.data.id),
          ok: true,
        });
      }

      case "support.lookup": {
        const search = normalizeSearch(payload.search);
        if (!search) {
          return json({
            businesses: [],
            invoices: [],
            payoutAudits: [],
            payouts: [],
            users: [],
          });
        }

        const [businesses, users, invoices, payouts, payoutAudits] = await Promise.all([
          buildBusinessRows(adminClient),
          buildUserRows(adminClient, search),
          adminClient.from("invoices").select("id, invoice_number, total_amount, status, business_id").ilike("invoice_number", `%${search}%`).limit(10),
          adminClient
            .from("workspace_payouts")
            .select(
              `
                id,
                business_id,
                amount,
                currency,
                status,
                failure_reason,
                provider_reference,
                provider_transfer_code,
                submitted_at,
                completed_at,
                failed_at,
                reversed_at,
                cancelled_at,
                created_at,
                scheduled_for,
                last_attempt_at,
                next_retry_at,
                retry_count,
                bill:bills (
                  bill_number
                ),
                vendor:vendors (
                  business_name
                ),
                bank:banks (
                  name,
                  bank_code
                )
              `,
            )
            .or(
              `provider_reference.ilike.%${search}%,provider_transfer_code.ilike.%${search}%,failure_reason.ilike.%${search}%`,
            )
            .order("created_at", { ascending: false })
            .limit(10),
          adminClient
            .from("audit_logs")
            .select("id, action, business_id, created_at, detail, summary")
            .or(`action.ilike.%${search}%,summary.ilike.%${search}%`)
            .order("created_at", { ascending: false })
            .limit(10),
        ]);

        if (invoices.error) throw invoices.error;
        if (payouts.error) throw payouts.error;
        if (payoutAudits.error) throw payoutAudits.error;

        const businessMatches = businesses.filter((row) =>
          `${row.businessId} ${row.businessName} ${row.ownerEmail}`.toLowerCase().includes(search),
        );
        const businessNameById = new Map(businesses.map((row) => [row.businessId, row.businessName]));
        const payoutBusinessNameById = new Map(businesses.map((row) => [row.businessId, row.businessName]));

        return json({
          businesses: businessMatches.slice(0, 8),
          invoices: (invoices.data ?? []).map((invoice) => ({
            amount: asNumber(invoice.total_amount),
            businessName: businessNameById.get(asString(invoice.business_id)) ?? "Workspace",
            invoiceId: asString(invoice.id),
            invoiceNumber: asString(invoice.invoice_number),
            status: asString(invoice.status),
          })),
          payoutAudits: (payoutAudits.data ?? []).map((row) => ({
            action: asString(row.action),
            businessName: businessNameById.get(asString(row.business_id)) ?? null,
            createdAt: asString(row.created_at),
            detail: asRecord(row.detail),
            id: row.id as number | string,
            summary: asString(row.summary),
          })),
          payouts: (payouts.data ?? []).map((row) => {
            const bill = Array.isArray((row as Record<string, unknown>).bill) ? (row as Record<string, unknown>).bill[0] : (row as Record<string, unknown>).bill;
            const vendor = Array.isArray((row as Record<string, unknown>).vendor) ? (row as Record<string, unknown>).vendor[0] : (row as Record<string, unknown>).vendor;
            const bank = Array.isArray((row as Record<string, unknown>).bank) ? (row as Record<string, unknown>).bank[0] : (row as Record<string, unknown>).bank;

            return {
              amount: asNumber((row as Record<string, unknown>).amount),
              bankName: asNullableString((bank as Record<string, unknown> | null | undefined)?.name ?? null),
              billNumber: asNullableString((bill as Record<string, unknown> | null | undefined)?.bill_number ?? null),
              businessName: payoutBusinessNameById.get(asString((row as Record<string, unknown>).business_id)) ?? "Workspace",
              completedAt: asNullableString((row as Record<string, unknown>).completed_at ?? null),
              createdAt: asString((row as Record<string, unknown>).created_at),
              currency: asString((row as Record<string, unknown>).currency) || "NGN",
              failureReason: asNullableString((row as Record<string, unknown>).failure_reason ?? null),
              lastAttemptAt: asNullableString((row as Record<string, unknown>).last_attempt_at ?? null),
              nextRetryAt: asNullableString((row as Record<string, unknown>).next_retry_at ?? null),
              payoutId: asString((row as Record<string, unknown>).id),
              providerReference: asNullableString((row as Record<string, unknown>).provider_reference ?? null),
              providerTransferCode: asNullableString((row as Record<string, unknown>).provider_transfer_code ?? null),
              recipientBankCode: asNullableString((bank as Record<string, unknown> | null | undefined)?.bank_code ?? null),
              retryCount: asNumber((row as Record<string, unknown>).retry_count),
              scheduledFor: asNullableString((row as Record<string, unknown>).scheduled_for ?? null),
              status: asString((row as Record<string, unknown>).status),
              submittedAt: asNullableString((row as Record<string, unknown>).submitted_at ?? null),
              vendorName: asNullableString((vendor as Record<string, unknown> | null | undefined)?.business_name ?? null),
            };
          }),
          users: users.slice(0, 8),
        });
      }

      case "support.quickAction": {
        const type = asString(payload.type);

        if (type === "send_notice") {
          await sendBusinessNotice({
            adminClient,
            businessId: asString(payload.businessId),
            message: asString(payload.message),
          });

          await insertAdminAuditLog({
            action: "admin_support_notice_sent",
            actorUserId: user.id,
            adminClient,
            businessId: asString(payload.businessId),
            detail: {
              business_id: asString(payload.businessId),
              message: asString(payload.message),
            },
            entityId: asString(payload.businessId),
            entityType: "business",
            summary: "Support notice sent",
          });
          return json({ ok: true });
        }

        if (type === "lookup_payment") {
          const reference = asString(payload.reference);
          const paymentResponse = await adminClient
            .from("payments")
            .select("id, business_id, payment_reference, amount, status, payment_type, created_at")
            .ilike("payment_reference", `%${reference}%`)
            .order("created_at", { ascending: false })
            .limit(10);

          if (paymentResponse.error) throw paymentResponse.error;

          await insertAdminAuditLog({
            action: "admin_support_payment_lookup",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              reference,
              result_count: paymentResponse.data?.length ?? 0,
            },
            entityId: null,
            entityType: "payment",
            summary: "Support payment lookup run",
          });

          return json({
            rows: paymentResponse.data ?? [],
          });
        }

        if (type === "lookup_payout") {
          const reference = asString(payload.reference);
          const payoutResponse = await adminClient
            .from("workspace_payouts")
            .select("id, business_id, amount, status, provider_reference, provider_transfer_code, created_at")
            .or(
              `provider_reference.ilike.%${reference}%,provider_transfer_code.ilike.%${reference}%`,
            )
            .order("created_at", { ascending: false })
            .limit(10);

          if (payoutResponse.error) throw payoutResponse.error;

          await insertAdminAuditLog({
            action: "admin_support_payout_lookup",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              reference,
              result_count: payoutResponse.data?.length ?? 0,
            },
            entityId: null,
            entityType: "payout",
            summary: "Support payout lookup run",
          });

          return json({
            rows: payoutResponse.data ?? [],
          });
        }

        if (type === "reset_password") {
          const email = normalizeSearch(payload.email);

          if (!email) {
            return json({ error: "Enter the user's email address first." }, 400);
          }

          const authUsers = await listAllAuthUsers(adminClient);
          const match = authUsers.find((authUser) => (authUser.email ?? "").toLowerCase() === email);

          if (!match?.email) {
            return json({ error: "That email does not belong to an existing Moniger account." }, 404);
          }

          const { redirectTo } = await sendPasswordResetEmail({
            adminClient,
            email: match.email,
            request,
          });

          await insertAdminAuditLog({
            action: "admin_support_password_reset_requested",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              email: match.email,
              redirect_to: redirectTo,
              target_user_id: match.id,
            },
            entityId: match.id,
            entityType: "profile",
            summary: "Support password reset requested",
          });

          return json({
            ok: true,
            message: `Password reset email sent to ${match.email}.`,
          });
        }

        return json({ error: "Unsupported support action." }, 400);
      }

      case "audit.list": {
        const auditResponse = await adminClient
          .from("audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200);
        const businessesResponse = await adminClient.from("businesses").select("id, name");
        const authUsers = await listAllAuthUsers(adminClient);

        if (auditResponse.error) throw auditResponse.error;
        if (businessesResponse.error) throw businessesResponse.error;

        const businessNameById = new Map((businessesResponse.data ?? []).map((business) => [asString(business.id), asString(business.name)]));
        const authEmailById = new Map(authUsers.map((authUser) => [authUser.id, authUser.email ?? null]));

        return json({
          rows: (auditResponse.data ?? []).map((row) => ({
            action: asString(row.action),
            actorEmail: authEmailById.get(asString(row.actor_user_id)) ?? null,
            businessName: businessNameById.get(asString(row.business_id)) ?? null,
            createdAt: asString(row.created_at),
            detail: asRecord(row.detail),
            id: row.id as number | string,
            isAdminAction: Boolean(asRecord(row.detail).admin_action) || asString(row.action).startsWith("admin_"),
            summary: asString(row.summary),
          })),
        });
      }

      case "health.check": {
        const resendApiKey = Deno.env.get("RESEND_API_KEY")?.trim() ?? "";
        const paystackSecretKey = Deno.env.get("PAYSTACK_SECRET_KEY")?.trim() ?? "";
        const currentDate = todayDate();
        const todayStart = new Date();
        todayStart.setUTCHours(0, 0, 0, 0);
        const tomorrowStart = new Date(todayStart);
        tomorrowStart.setUTCDate(tomorrowStart.getUTCDate() + 1);
        const checks = await Promise.all([
          pingService({
            adminClient,
            check: async () => {
              const response = await adminClient.from("businesses").select("id").limit(1);
              if (response.error) throw response.error;
            },
            service: "Supabase Database",
          }),
          pingService({
            adminClient,
            check: async () => {
              const response = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1 });
              if (response.error) throw response.error;
            },
            service: "Supabase Auth",
          }),
          pingService({
            adminClient,
            check: async () => {
              const response = await adminClient.storage.listBuckets();
              if (response.error) throw response.error;
            },
            service: "Supabase Storage",
          }),
          pingService({
            adminClient,
            check: async () => {
              if (!resendApiKey) {
                throw new Error("Resend API key not configured.");
              }

              const response = await fetch("https://api.resend.com/domains", {
                headers: { Authorization: `Bearer ${resendApiKey}` },
              });

              if (!response.ok) {
                throw new Error("Resend API unavailable.");
              }
            },
            service: "Email Delivery (Resend)",
          }),
          pingService({
            adminClient,
            check: async () => {
              if (!paystackSecretKey) {
                throw new Error("Paystack secret key not configured.");
              }

              const response = await fetch("https://api.paystack.co/bank?perPage=1", {
                headers: { Authorization: `Bearer ${paystackSecretKey}` },
              });

              if (!response.ok) {
                throw new Error("Paystack API unavailable.");
              }
            },
            service: "Payment Webhooks (Paystack)",
          }),
          pingService({
            adminClient,
            check: async () => {
              const response = await fetch(`${supabaseUrl}/functions/v1/admin-console`, {
                method: "OPTIONS",
              });

              if (!response.ok) {
                throw new Error("Edge Functions unavailable.");
              }
            },
            service: "Edge Functions",
          }),
        ]);

        const platformHealthResponse = await adminClient
          .from("platform_health_checks")
          .select("*")
          .order("checked_at", { ascending: false })
          .limit(200);
        const webhookEventsResponse = await adminClient
          .from("platform_webhook_events")
          .select("*")
          .order("received_at", { ascending: false })
          .limit(20);
        const invoiceVolumeResponse = await adminClient
          .from("invoices")
          .select("id", { count: "exact", head: true })
          .gte("created_at", todayStart.toISOString())
          .lt("created_at", tomorrowStart.toISOString());
        const paymentsConfirmedResponse = await adminClient
          .from("payments")
          .select("id", { count: "exact", head: true })
          .eq("status", "completed")
          .eq("paid_on", currentDate);

        if (platformHealthResponse.error) throw platformHealthResponse.error;
        if (webhookEventsResponse.error) throw webhookEventsResponse.error;
        if (invoiceVolumeResponse.error) throw invoiceVolumeResponse.error;
        if (paymentsConfirmedResponse.error) throw paymentsConfirmedResponse.error;

        return json({
          allSystemsOperational: checks.every((check) => check.status === "operational"),
          failedWebhookEvents24h: (webhookEventsResponse.data ?? []).filter((row) => asString(row.status) === "failed").length,
          invoiceVolumeToday: invoiceVolumeResponse.count ?? 0,
          paymentsConfirmedToday: paymentsConfirmedResponse.count ?? 0,
          responseTimeSamples: getResponseTimeSamples(
            (platformHealthResponse.data ?? []).map((row) => asRecord(row)).filter((row) => asString(row.service) === "Supabase Database"),
          ),
          services: checks,
          uptimeLabel: `${((checks.filter((check) => check.status === "operational").length / checks.length) * 100).toFixed(1)}%`,
          webhookEvents: (webhookEventsResponse.data ?? []).map((row) => ({
            amount: row.amount === null ? null : asNumber(row.amount),
            businessName: "Platform",
            eventType: asString(row.event_type),
            id: asString(row.id),
            processingTimeMs: row.processing_time_ms === null ? null : asNumber(row.processing_time_ms),
            receivedAt: asString(row.received_at),
            status: asString(row.status),
          })),
        });
      }

      case "settings.get": {
        const [adminUsersResponse, platformConfigResponse, authUsers] = await Promise.all([
          adminClient.from("admin_users").select("*").order("created_at", { ascending: true }),
          adminClient.from("platform_config").select("*").order("key", { ascending: true }),
          listAllAuthUsers(adminClient),
        ]);

        if (adminUsersResponse.error) throw adminUsersResponse.error;
        if (platformConfigResponse.error) throw platformConfigResponse.error;

        const authUserById = new Map(authUsers.map((authUser) => [authUser.id, authUser]));

        return json({
          adminUsers: (adminUsersResponse.data ?? []).map((row) => {
            const authUser = authUserById.get(asString(row.user_id));
            return {
              addedAt: asString(row.created_at),
              adminUserId: asString(row.id),
              email: authUser?.email ?? "Unknown",
              fullName: typeof authUser?.user_metadata?.name === "string" ? authUser.user_metadata.name : null,
              role: asString(row.role),
              userId: asString(row.user_id),
            };
          }),
          platformConfig: (platformConfigResponse.data ?? []).map((row) => ({
            key: asString(row.key),
            updatedAt: asString(row.updated_at),
            value: row.value ? asRecord(row.value) : null,
          })),
        });
      }

      case "settings.adminUser": {
        if (asString(adminAccess.role) !== "super_admin") {
          return json({ error: "Only super admins can manage admin users." }, 403);
        }

        const type = asString(payload.type);

        if (type === "update" || type === "remove") {
          const targetAdminUserId = asString(payload.adminUserId);
          const targetAdminResponse = await adminClient
            .from("admin_users")
            .select("id, user_id, role")
            .eq("id", targetAdminUserId)
            .maybeSingle();

          if (targetAdminResponse.error) {
            throw targetAdminResponse.error;
          }

          if (!targetAdminResponse.data) {
            return json({ error: "That admin account could not be found." }, 404);
          }

          if (targetAdminResponse.data.user_id === user.id) {
            return json({ error: "You cannot remove or downgrade your own admin access." }, 400);
          }

          const isDowngradingLastSuperAdmin =
            targetAdminResponse.data.role === "super_admin" &&
            (type === "remove" || asString(payload.role) === "support");

          if (isDowngradingLastSuperAdmin) {
            const superAdminCountResponse = await adminClient
              .from("admin_users")
              .select("id", { count: "exact", head: true })
              .eq("role", "super_admin");

            if (superAdminCountResponse.error) {
              throw superAdminCountResponse.error;
            }

            if ((superAdminCountResponse.count ?? 0) <= 1) {
              return json({ error: "The last super admin cannot be removed or downgraded." }, 400);
            }
          }
        }

        if (type === "add") {
          const email = normalizeSearch(payload.email);
          const role = asString(payload.role) || "support";
          if (!email || !email.includes("@") || !["support", "super_admin"].includes(role)) {
            return json({ error: "Enter a valid email and supported admin role." }, 400);
          }

          const authUsers = await listAllAuthUsers(adminClient);
          let match = authUsers.find((authUser) => (authUser.email ?? "").toLowerCase() === email);
          let invited = false;

          if (!match) {
            const inviteResponse = await adminClient.auth.admin.inviteUserByEmail(email, {
              redirectTo: `${getAppBaseUrl(request)}/accept-invite`,
            });

            if (inviteResponse.error || !inviteResponse.data.user) {
              throw inviteResponse.error ?? new Error("The admin invitation could not be created.");
            }

            match = inviteResponse.data.user as AuthUserRecord;
            invited = true;
          }

          await adminClient.from("admin_users").upsert({
            role,
            user_id: match.id,
          });

          await insertAdminAuditLog({
            action: "admin_access_granted",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: { target_user_id: match.id, role },
            entityId: match.id,
            entityType: "profile",
            summary: "Admin access granted",
          });

          return json({ invited, ok: true });
        }

        if (type === "update") {
          const updateResponse = await adminClient.from("admin_users").update({
            role: asString(payload.role),
          }).eq("id", asString(payload.adminUserId));

          if (updateResponse.error) {
            throw updateResponse.error;
          }

          await insertAdminAuditLog({
            action: "admin_access_role_updated",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              admin_user_id: asString(payload.adminUserId),
              role: asString(payload.role),
            },
            entityId: asString(payload.adminUserId),
            entityType: "admin_user",
            summary: "Admin role updated",
          });

          return json({ ok: true });
        }

        if (type === "remove") {
          const removeResponse = await adminClient.from("admin_users").delete().eq("id", asString(payload.adminUserId));

          if (removeResponse.error) {
            throw removeResponse.error;
          }

          await insertAdminAuditLog({
            action: "admin_access_revoked",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              admin_user_id: asString(payload.adminUserId),
            },
            entityId: asString(payload.adminUserId),
            entityType: "admin_user",
            summary: "Admin access revoked",
          });
          return json({ ok: true });
        }

        return json({ error: "Unsupported admin user action." }, 400);
      }

      case "settings.platformConfig": {
        const configKey = asString(payload.key);
        if (configKey === "subscription_renewal_settings" && asString(adminAccess.role) !== "super_admin") {
          return json({ error: "Only super admins can configure subscription renewal settings." }, 403);
        }
        if (configKey === "subscription_renewal_settings") {
          const config = asRecord(payload.value);
          const noticeDays = Number(config.noticeDays);
          const finalNoticeHours = Number(config.finalNoticeHours);
          if (!Number.isInteger(noticeDays) || noticeDays < 1 || noticeDays > 60 || !Number.isInteger(finalNoticeHours) || finalNoticeHours < 1 || finalNoticeHours > 168) {
            return json({ error: "Renewal notice timing must be a whole number between 1–60 days and 1–168 hours." }, 400);
          }
        }
        if (configKey === "subscription_trial_settings") {
          if (asString(adminAccess.role) !== "super_admin") {
            return json({ error: "Only super admins can configure subscription trial settings." }, 403);
          }
          const config = asRecord(payload.value);
          const durationValue = Number(config.durationValue);
          const durationUnit = asString(config.durationUnit);
          const maxDuration = durationUnit === "minutes" ? 20160 : durationUnit === "days" ? 30 : 0;
          if (!Number.isInteger(durationValue) || durationValue < 1 || durationValue > maxDuration) {
            return json({ error: "Trial duration must be a whole number between 1–30 days or 1–20,160 minutes." }, 400);
          }
        }
        await adminClient.from("platform_config").upsert({
          key: configKey,
          value: asRecord(payload.value),
        }, {
          onConflict: "key",
        });

        await insertAdminAuditLog({
          action: "admin_platform_config_updated",
          actorUserId: user.id,
          adminClient,
          businessId: null,
          detail: { key: asString(payload.key) },
          entityId: null,
          entityType: "platform_config",
          summary: "Platform configuration updated",
        });

        return json({ ok: true });
      }

      case "settings.dangerAction": {
        if (asString(adminAccess.role) !== "super_admin") {
          return json({ error: "Only super admins can run danger-zone actions." }, 403);
        }

        const type = asString(payload.type);

        if (type === "preview_delete_all_non_super_admin_data") {
          const plan = await buildGlobalDataDeletionPlan(adminClient);
          return json({
            protectedSuperAdminCount: plan.protectedSuperAdminIds.length,
            targetUserCount: plan.targetUserIds.length,
            targetBusinessCount: plan.targetBusinessIds.length,
            records: plan.records,
            totalRecords: plan.totalRecords,
            confirmation: globalDataDeletionConfirmation,
            bulkConfirmation: buildGlobalDataDeletionBulkConfirmation(plan.targetUserIds.length, plan.targetBusinessIds.length),
          });
        }

        if (type === "delete_all_non_super_admin_data") {
          const confirmation = asString(payload.confirmation).trim().toUpperCase();
          const reason = asString(payload.reason).trim();
          const plan = await buildGlobalDataDeletionPlan(adminClient);
          const bulkConfirmation = buildGlobalDataDeletionBulkConfirmation(plan.targetUserIds.length, plan.targetBusinessIds.length);

          if (!canManageGlobalDataDeletion(adminAccess.role)) {
            return json({ error: "Only super admins can delete non-super-admin data." }, 403);
          }
          if (confirmation !== globalDataDeletionConfirmation) {
            return json({ error: `Type ${globalDataDeletionConfirmation} to confirm this deletion.` }, 400);
          }
          if (reason.length < 20) {
            return json({ error: "Provide a deletion reason with at least 20 characters." }, 400);
          }
          if (asString(payload.bulkConfirmation).trim().toUpperCase() !== bulkConfirmation) {
            return json({ error: `Type ${bulkConfirmation} to confirm the current deletion scope.` }, 400);
          }
          if (!plan.protectedSuperAdminIds.includes(user.id)) {
            return json({ error: "The current account is not in the protected Super Admin set." }, 409);
          }
          if (plan.targetUserIds.includes(user.id)) {
            return json({ error: "The current Super Admin cannot be included in the deletion scope." }, 409);
          }
          if (plan.targetUserIds.length === 0 && plan.targetBusinessIds.length === 0) {
            return json({ error: "No non-super-admin user data is available to delete." }, 400);
          }

          const manifestResponse = await adminClient
            .from("admin_global_data_deletion_manifests")
            .insert({
              actor_user_id: user.id,
              protected_super_admin_ids: plan.protectedSuperAdminIds,
              target_user_ids: plan.targetUserIds,
              target_business_ids: plan.targetBusinessIds,
              planned_records: plan.records,
              reason,
            })
            .select("id")
            .single();
          if (manifestResponse.error) throw manifestResponse.error;
          const manifestId = asString(manifestResponse.data?.id);

          try {
            await removeBillAttachmentFiles(adminClient, plan.targetBusinessIds);

            if (plan.targetBusinessIds.length > 0) {
              const deleteBusinessesResponse = await adminClient
                .from("businesses")
                .delete()
                .in("id", plan.targetBusinessIds);
              if (deleteBusinessesResponse.error) throw deleteBusinessesResponse.error;
            }

            for (const targetUserId of plan.targetUserIds) {
              const deleteUserResponse = await adminClient.auth.admin.deleteUser(targetUserId);
              if (deleteUserResponse.error) throw deleteUserResponse.error;
            }

            const manifestUpdate = await adminClient
              .from("admin_global_data_deletion_manifests")
              .update({
                completed_at: new Date().toISOString(),
                deleted_records: {
                  ...plan.records,
                  businesses: plan.targetBusinessIds.length,
                  users: plan.targetUserIds.length,
                },
                status: "completed",
              })
              .eq("id", manifestId);
            if (manifestUpdate.error) throw manifestUpdate.error;
          } catch (error) {
            await adminClient.from("admin_global_data_deletion_manifests").update({
              failure_reason: error instanceof Error ? error.message : "Unknown deletion failure.",
              status: "failed",
            }).eq("id", manifestId);
            throw error;
          }

          await insertAdminAuditLog({
            action: "admin_global_non_super_admin_data_deleted",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              deleted_records: {
                ...plan.records,
                businesses: plan.targetBusinessIds.length,
                users: plan.targetUserIds.length,
              },
              manifest_id: manifestId,
              protected_super_admin_count: plan.protectedSuperAdminIds.length,
              reason,
            },
            entityId: null,
            entityType: "global_data_deletion",
            summary: "All non-super-admin user data deleted",
          });

          return json({
            ok: true,
            manifestId,
            protectedSuperAdminCount: plan.protectedSuperAdminIds.length,
            deleted: {
              ...plan.records,
              businesses: plan.targetBusinessIds.length,
              users: plan.targetUserIds.length,
            },
          });
        }

        if (type === "export_platform_data") {
          const [businesses, members, invoices, bills, payments] = await Promise.all([
            adminClient.from("businesses").select("*"),
            adminClient.from("business_members").select("*"),
            adminClient.from("invoices").select("*"),
            adminClient.from("bills").select("*"),
            adminClient.from("payments").select("*"),
          ]);

          await insertAdminAuditLog({
            action: "admin_platform_exported",
            actorUserId: user.id,
            adminClient,
            businessId: null,
            detail: {
              bill_count: bills.data?.length ?? 0,
              business_count: businesses.data?.length ?? 0,
              invoice_count: invoices.data?.length ?? 0,
              member_count: members.data?.length ?? 0,
              payment_count: payments.data?.length ?? 0,
            },
            entityId: null,
            entityType: "platform_export",
            summary: "Platform data exported",
          });

          return json({
            bills: bills.data ?? [],
            businesses: businesses.data ?? [],
            invoices: invoices.data ?? [],
            members: members.data ?? [],
            payments: payments.data ?? [],
          });
        }

        if (type === "purge_demo_data") {
          return json({
            ok: false,
            message: "Demo data purge is not wired in this environment.",
          });
        }

        return json({ error: "Unsupported danger action." }, 400);
      }

      default:
        return json({ error: "Unsupported admin action." }, 400);
    }
  } catch (error) {
    logSafeEdgeError("admin-console error", error);
    return json(
      {
        error: error instanceof Error ? error.message : "The admin console request failed.",
      },
      500,
    );
  }
});
