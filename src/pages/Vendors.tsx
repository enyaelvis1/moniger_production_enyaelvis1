import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Banknote, CheckCircle2, Eye, Loader2, Pencil, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import AppLayout from "@/components/app/AppLayout";
import DataPage from "@/components/app/DataPage";
import { DirectorySpreadsheetTools } from "@/components/app/DirectorySpreadsheetTools";
import StatusBadge from "@/components/app/StatusBadge";
import { useAuth } from "@/contexts/AuthContext";
import { useSettingsData } from "@/hooks/use-settings-data";
import { useWorkspaceSubscription } from "@/hooks/use-workspace-subscription";
import { useToast } from "@/hooks/use-toast";
import { useVendorMutations, useVendorsDirectory, useBanksList, type VendorDirectoryItem } from "@/hooks/use-directory-data";
import { useSearchParamState } from "@/hooks/use-search-param";
import { Button } from "@/components/ui/button";
import { AdvancedFilter } from "@/components/ui/advanced-filter";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BankDirectorySelect } from "@/components/app/BankDirectorySelect";
import { formatNaira } from "@/data/seedData";
import { getFormFieldAriaProps } from "@/lib/accessibility";
import {
  getStringFilterValue,
  isNumberRangeFilterValue,
  matchesNumberRange,
  type AdvancedFilterDefinition,
  type AdvancedFilterState,
} from "@/lib/advanced-filters";
import { createFormValidator, getFriendlyErrorMessage, ValidationRules } from "@/lib/error-handling";
import { isValidPhoneNumber, limitPhoneInput, normalizePhoneNumber, phonePlaceholder } from "@/lib/phone";
import { importTemplates } from "@/lib/import-templates";
import {
  getWorkspacePayoutErrorMessage,
  requestWorkspaceBillPayout,
} from "@/lib/workspace-payout-execution";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const billStatusVariant = (status: VendorDirectoryItem["bills"][number]["status"]) => {
  const variants = {
    overdue: "red",
    paid: "green",
    scheduled: "blue",
    unpaid: "amber",
  } as const;

  return variants[status];
};

const billStatusLabel = (status: VendorDirectoryItem["bills"][number]["status"]) =>
  status.charAt(0).toUpperCase() + status.slice(1);

const getPayableBills = (vendor: VendorDirectoryItem) =>
  vendor.bills.filter(
    (bill) =>
      bill.amountDue > 0 && (bill.status === "unpaid" || bill.status === "overdue"),
  );

const normalizeRequiredText = (value: string) => value.replace(/\s+/g, " ").trim();
const normalizeOptionalText = (value: string) => {
  const normalized = normalizeRequiredText(value);
  return normalized || null;
};

const getErrorMessage = (error: unknown, fallbackMessage: string) =>
  getFriendlyErrorMessage(error, fallbackMessage);

const getDeleteErrorMessage = (error: unknown, entityName: string) => {
  const message = getErrorMessage(error, `Unable to delete ${entityName}.`);
  const normalizedMessage = message.toLowerCase();

  if (normalizedMessage.includes("violates foreign key constraint")) {
    return `This ${entityName} already has linked records and cannot be deleted yet.`;
  }

  return message;
};

type VendorFormState = {
  accountName: string;
  accountNumber: string;
  bankName: string;
  bankId: string;
  businessName: string;
  contactName: string;
  email: string;
  notes: string;
  phone: string;
};
type VendorFormErrors = Partial<Record<"accountNumber" | "businessName" | "email" | "phone", string>>;
type VendorFormStep = "business" | "payout";

const emptyForm: VendorFormState = {
  accountName: "",
  accountNumber: "",
  bankName: "",
  bankId: "",
  businessName: "",
  contactName: "",
  email: "",
  notes: "",
  phone: "",
};

const vendorFormValidator = createFormValidator({
  accountNumber: [ValidationRules.optional(ValidationRules.accountNumber())],
  businessName: [ValidationRules.trimmedRequired()],
  email: [ValidationRules.optional(ValidationRules.email())],
  phone: [ValidationRules.optional(ValidationRules.phone())],
});
const inputErrorClassName = "border-destructive focus-visible:ring-destructive";
const inlineErrorClassName = "text-sm font-medium text-destructive";
const vendorImportTemplate = importTemplates.find((template) => template.key === "vendors")!;
const maskAccountNumber = (value: string | null) => {
  const digits = value?.replace(/\D/g, "") ?? "";
  return digits.length >= 4 ? `****${digits.slice(-4)}` : value || null;
};
const vendorSpreadsheetColumns = vendorImportTemplate.headers.map((header) => ({
  header,
  value: (row: VendorDirectoryItem) => ({
    account_name: row.accountName,
    account_number: maskAccountNumber(row.accountNumber),
    bank_name: row.bankName,
    business_name: row.businessName,
    contact_name: row.contactName,
    email: row.email,
    phone: row.phone,
  }[header as keyof VendorDirectoryItem]),
}));
const vendorStepOrder: VendorFormStep[] = ["business", "payout"];
const vendorStepMeta: Record<VendorFormStep, { description: string; index: number; title: string }> = {
  business: {
    description: "Business and contact",
    index: 1,
    title: "Business",
  },
  payout: {
    description: "Payout and notes",
    index: 2,
    title: "Payout",
  },
};

const VendorsPage = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const settingsQuery = useSettingsData(user?.id);
  const workspaceSubscription = useWorkspaceSubscription();
  const businessId = settingsQuery.data?.business?.id;
  const vendorsQuery = useVendorsDirectory(businessId);
  const banksQuery = useBanksList();
  const { createVendor, deleteVendor, importVendors, updateVendor } = useVendorMutations(businessId, user?.id);

  const [search, setSearch] = useSearchParamState();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [detailVendorId, setDetailVendorId] = useState<string | null>(null);
  const [payoutVendorId, setPayoutVendorId] = useState<string | null>(null);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [form, setForm] = useState<VendorFormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<VendorFormErrors>({});
  const [formStep, setFormStep] = useState<VendorFormStep>("business");
  const [hasTriedVendorStepAdvance, setHasTriedVendorStepAdvance] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilterState>({});

  const allVendors = useMemo(() => vendorsQuery.data ?? [], [vendorsQuery.data]);
  const detailVendor = useMemo(
    () => allVendors.find((vendor) => vendor.id === detailVendorId) ?? null,
    [allVendors, detailVendorId],
  );
  const payoutVendor = useMemo(
    () => allVendors.find((vendor) => vendor.id === payoutVendorId) ?? null,
    [allVendors, payoutVendorId],
  );
  const payoutVendorBills = useMemo(
    () => (payoutVendor ? getPayableBills(payoutVendor) : []),
    [payoutVendor],
  );
  const payoutVendorBankReady = Boolean(
    payoutVendor?.bankId &&
      payoutVendor.accountNumber?.trim() &&
      banksQuery.data?.some((bank) => bank.id === payoutVendor.bankId && bank.bank_code),
  );
  const advancedFilterDefinitions: AdvancedFilterDefinition[] = useMemo(
    () => [
      {
        emptyLabel: "All contact states",
        id: "contactState",
        label: "Contact Coverage",
        options: [
          { label: "Has email", value: "with-email" },
          { label: "Has contact name", value: "with-contact-name" },
          { label: "Missing contact details", value: "missing-contact" },
        ],
        type: "select",
      },
      {
        emptyLabel: "All bank states",
        id: "bankState",
        label: "Bank Details",
        options: [
          { label: "Has bank details", value: "with-bank-details" },
          { label: "Missing bank details", value: "missing-bank-details" },
        ],
        type: "select",
      },
      {
        emptyLabel: "All activity",
        id: "activity",
        label: "Bill Activity",
        options: [
          { label: "With bill history", value: "with-bills" },
          { label: "Without bill history", value: "without-bills" },
        ],
        type: "select",
      },
      {
        id: "totalPaid",
        label: "Total Paid",
        maxPlaceholder: "10000000",
        minPlaceholder: "0",
        step: "0.01",
        type: "number-range",
      },
    ],
    [],
  );

  useEffect(() => {
    if (detailVendorId && !detailVendor) {
      setDetailVendorId(null);
    }
  }, [detailVendor, detailVendorId]);

  const filtered = useMemo(() => {
    let list = allVendors;
    const contactState = getStringFilterValue(advancedFilters.contactState);
    const bankState = getStringFilterValue(advancedFilters.bankState);
    const activityFilter = getStringFilterValue(advancedFilters.activity);
    const totalPaidRange = isNumberRangeFilterValue(advancedFilters.totalPaid) ? advancedFilters.totalPaid : undefined;

    if (tab === "Paid") {
      list = list.filter((vendor) => vendor.totalPaid > 0);
    }

    list = list.filter((vendor) => {
      if (contactState === "with-email" && !vendor.email) {
        return false;
      }

      if (contactState === "with-contact-name" && !vendor.contactName) {
        return false;
      }

      if (contactState === "missing-contact" && (vendor.email || vendor.contactName || vendor.phone)) {
        return false;
      }

      const hasBankDetails = Boolean(vendor.bankName && vendor.accountName && vendor.accountNumber);
      if (bankState === "with-bank-details" && !hasBankDetails) {
        return false;
      }

      if (bankState === "missing-bank-details" && hasBankDetails) {
        return false;
      }

      if (activityFilter === "with-bills" && vendor.bills.length === 0) {
        return false;
      }

      if (activityFilter === "without-bills" && vendor.bills.length > 0) {
        return false;
      }

      if (!matchesNumberRange(vendor.totalPaid, totalPaidRange)) {
        return false;
      }

      return true;
    });

    if (!search) {
      return list;
    }

    const normalizedSearch = search.toLowerCase();
    return list.filter(
      (vendor) =>
        vendor.businessName.toLowerCase().includes(normalizedSearch) ||
        (vendor.email ?? "").toLowerCase().includes(normalizedSearch) ||
        (vendor.contactName ?? "").toLowerCase().includes(normalizedSearch),
    );
  }, [advancedFilters.activity, advancedFilters.bankState, advancedFilters.contactState, advancedFilters.totalPaid, allVendors, search, tab]);

  const tabs = useMemo(
    () => [
      { label: "All", count: allVendors.length, value: "All" },
      { label: "Paid", count: allVendors.filter((vendor) => vendor.totalPaid > 0).length, value: "Paid" },
    ],
    [allVendors],
  );

  const isSettingsLoading = settingsQuery.isLoading && !settingsQuery.data;
  const isVendorsLoading = vendorsQuery.isLoading && !vendorsQuery.data;
  const isMutating = createVendor.isPending || deleteVendor.isPending || updateVendor.isPending;
  const starterVendorLimit = workspaceSubscription.subscription?.plan === "starter" && !workspaceSubscription.entitlements.hasTestPlanAccess;
  const vendorLimitReached = starterVendorLimit && allVendors.length >= 3;

  const openCreateModal = () => {
    setEditingVendorId(null);
    setForm(emptyForm);
    setFormErrors({});
    setFormStep("business");
    setHasTriedVendorStepAdvance(false);
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get("create") !== "1" || modalOpen || !businessId) {
      return;
    }

    openCreateModal();
    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.delete("create");
    setSearchParams(nextSearchParams, { replace: true });
  }, [businessId, modalOpen, searchParams, setSearchParams]);

  const openEditModal = (vendor: VendorDirectoryItem) => {
    setEditingVendorId(vendor.id);
    setForm({
      accountName: vendor.accountName ?? "",
      accountNumber: vendor.accountNumber ?? "",
      bankName: vendor.bankName ?? "",
      bankId: vendor.bankId ?? "",
      businessName: vendor.businessName,
      contactName: vendor.contactName ?? "",
      email: vendor.email ?? "",
      notes: vendor.notes ?? "",
      phone: vendor.phone ?? "",
    });
    setFormErrors({});
    setFormStep("business");
    setHasTriedVendorStepAdvance(false);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (isMutating) {
      return;
    }

    setModalOpen(false);
    setEditingVendorId(null);
    setForm(emptyForm);
    setFormErrors({});
    setFormStep("business");
    setHasTriedVendorStepAdvance(false);
  };

  const clearFormError = (field: keyof VendorFormErrors) => {
    setFormErrors((currentErrors) => {
      if (!currentErrors[field]) {
        return currentErrors;
      }

      const nextErrors = { ...currentErrors };
      delete nextErrors[field];
      return nextErrors;
    });
  };

  const getVendorStepErrors = (step: VendorFormStep): VendorFormErrors => {
    const validationErrors = vendorFormValidator({
      accountNumber: form.accountNumber.trim(),
      businessName: form.businessName,
      email: form.email.trim(),
      phone: form.phone.trim(),
    }) as VendorFormErrors;

    if (step === "business") {
      return {
        businessName: validationErrors.businessName,
        email: validationErrors.email,
        phone: validationErrors.phone,
      };
    }

    return {
      accountNumber: validationErrors.accountNumber,
    };
  };

  const goToVendorStep = (nextStep: VendorFormStep) => {
    const currentStepIndex = vendorStepOrder.indexOf(formStep);
    const nextStepIndex = vendorStepOrder.indexOf(nextStep);

    if (nextStepIndex <= currentStepIndex) {
      setFormStep(nextStep);
      return;
    }

    setHasTriedVendorStepAdvance(true);
    const stepErrors = getVendorStepErrors(formStep);
    const hasErrors = Object.values(stepErrors).some(Boolean);

    if (hasErrors) {
      setFormErrors((currentErrors) => ({ ...currentErrors, ...stepErrors }));
      return;
    }

    setFormErrors((currentErrors) => {
      const nextErrors = { ...currentErrors };
      if (formStep === "business") {
        delete nextErrors.businessName;
        delete nextErrors.email;
        delete nextErrors.phone;
      }
      if (formStep === "payout") {
        delete nextErrors.accountNumber;
      }
      return nextErrors;
    });
    setFormStep(nextStep);
    setHasTriedVendorStepAdvance(false);
  };

  const handleSaveVendor = async () => {
    const validationErrors = vendorFormValidator({
      accountNumber: form.accountNumber.trim(),
      businessName: form.businessName,
      email: form.email.trim(),
      phone: form.phone.trim(),
    }) as VendorFormErrors;

    if (Object.keys(validationErrors).length > 0) {
      setHasTriedVendorStepAdvance(true);
      setFormErrors(validationErrors);
      setFormStep(validationErrors.accountNumber ? "payout" : "business");
      return;
    }

    const normalizedBusinessName = normalizeRequiredText(form.businessName);

    // Workspace users may select an existing bank, but bank creation is admin-only.
    let selectedBankId: string | null = form.bankId?.trim() || null;
    let selectedBankName: string | null = form.bankName || null;

    if (selectedBankId) {
      const foundById = banksQuery.data?.find((b) => b.id === selectedBankId);
      if (foundById) {
        selectedBankName = foundById.name;
      } else {
        // Support legacy drafts that stored a bank name instead of its database id.
        const foundByName = banksQuery.data?.find((b) => b.name.toLowerCase() === selectedBankId?.toLowerCase());
        if (foundByName) {
          selectedBankId = foundByName.id;
          selectedBankName = foundByName.name;
        } else {
          toast({
            title: "Select an active bank",
            description: "Choose a bank from the approved bank list. Contact an administrator to add a missing bank.",
            variant: "destructive",
          });
          return;
        }
      }
    }

    const payload = {
      account_name: normalizeOptionalText(form.accountName),
      account_number: normalizeOptionalText(form.accountNumber),
      bank_name: normalizeOptionalText(selectedBankName ?? form.bankName),
      bank_id: selectedBankId,
      business_name: normalizedBusinessName,
      contact_name: normalizeOptionalText(form.contactName),
      email: normalizeOptionalText(form.email),
      notes: normalizeOptionalText(form.notes),
      phone: normalizePhoneNumber(form.phone),
    };

    try {
      if (editingVendorId) {
        await updateVendor.mutateAsync({ values: payload, vendorId: editingVendorId });
        toast({ title: "Vendor updated", description: `${normalizedBusinessName} has been updated.` });
      } else {
        await createVendor.mutateAsync(payload);
        toast({ title: "Vendor added", description: `${normalizedBusinessName} has been added to your vendor list.` });
      }

      setFormErrors({});
      closeModal();
    } catch (error) {
      toast({
        title: editingVendorId ? "Unable to update vendor" : "Unable to add vendor",
        description: getErrorMessage(error, "Please try again."),
        variant: "destructive",
      });
    }
  };

  const handleImportVendors = async (rows: Array<Record<string, string>>) => {
    const invalidPhoneRow = rows.findIndex((row) => row.phone && !isValidPhoneNumber(row.phone));
    if (invalidPhoneRow >= 0) {
      throw new Error(`Row ${invalidPhoneRow + 2}: phone must be an 11-digit Nigerian number, such as 0801 234 5678.`);
    }

    const invalidAccountRow = rows.findIndex((row) => row.account_number && !/^\d{10,12}$/.test(row.account_number.replace(/\s/g, "")));
    if (invalidAccountRow >= 0) {
      throw new Error(`Row ${invalidAccountRow + 2}: account number must contain 10-12 digits.`);
    }

    await importVendors.mutateAsync(rows.map((row) => ({
      account_name: normalizeOptionalText(row.account_name),
      account_number: normalizeOptionalText(row.account_number?.replace(/\s/g, "")),
      bank_name: normalizeOptionalText(row.bank_name),
      business_name: normalizeRequiredText(row.business_name),
      contact_name: normalizeOptionalText(row.contact_name),
      email: normalizeOptionalText(row.email),
      phone: normalizePhoneNumber(row.phone),
    })));
    toast({ title: "Vendors imported", description: `${rows.length} vendor${rows.length === 1 ? "" : "s"} added.` });
  };

  const handleDeleteVendor = async (vendor: VendorDirectoryItem) => {
    const confirmed = window.confirm(`Delete ${vendor.businessName}? This cannot be undone.`);

    if (!confirmed) {
      return;
    }

    try {
      await deleteVendor.mutateAsync({ vendorId: vendor.id, vendorName: vendor.businessName });
      toast({ title: "Vendor deleted", description: `${vendor.businessName} has been removed.` });
    } catch (error) {
      toast({
        title: "Unable to delete vendor",
        description: getDeleteErrorMessage(error, "vendor"),
        variant: "destructive",
      });
    }
  };

  const handlePayVendorBill = async (bill: VendorDirectoryItem["bills"][number]) => {
    if (!businessId || !user?.id) {
      toast({
        title: "Unable to start payout",
        description: "A signed-in workspace owner, admin, or accountant is required before you can pay a bill.",
        variant: "destructive",
      });
      return;
    }

    setPayingBillId(bill.id);
    let payoutResult: Awaited<ReturnType<typeof requestWorkspaceBillPayout>> | null = null;

    try {
      payoutResult = await requestWorkspaceBillPayout({
        billId: bill.id,
        businessId,
        idempotencyKey: `bill-${bill.id}`,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bills", businessId] }),
        queryClient.invalidateQueries({ queryKey: ["vendors", businessId] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-payouts", businessId] }),
      ]);

      toast({
        title: payoutResult.payoutStatus === "pending_approval" ? "Payout needs approval" : "Payout submitted",
        description:
          payoutResult.payoutStatus === "pending_approval"
            ? `${bill.billNumber} is waiting for approval before it can be submitted.`
            : `${bill.billNumber} has been sent for payout and will update when the transfer settles.`,
      });
      setPayoutVendorId(null);
    } catch (error) {
      if (payoutResult) {
        toast({
          title: "Payout submitted, but records could not refresh",
          description: `${bill.billNumber} was sent for payout. Refresh the page to check its latest status.`,
          variant: "destructive",
        });
        setPayoutVendorId(null);
        return;
      }

      toast({
        title: "Unable to start payout",
        description: getWorkspacePayoutErrorMessage(error, "Please try again."),
        variant: "destructive",
      });
    } finally {
      setPayingBillId(null);
    }
  };

  const currentVendorStepErrors = getVendorStepErrors(formStep);
  const currentVendorStepMessage =
    (hasTriedVendorStepAdvance ? Object.values(currentVendorStepErrors).find((value): value is string => Boolean(value)) : undefined) ??
    (formStep === "business"
      ? "Add the core vendor identity so the payout step has the right context."
      : "Finish payout details if you want this vendor ready for payable workflows.");

  const formBankLabel = banksQuery.data?.find((b) => b.id === form.bankId)?.name ?? form.bankName;

  const columns = [
    {
      key: "name",
      header: "Vendor Name",
      render: (row: VendorDirectoryItem) => <span className="font-medium text-foreground">{row.businessName}</span>,
    },
    { key: "email", header: "Email", render: (row: VendorDirectoryItem) => row.email || "—" },
    { key: "phone", header: "Phone", render: (row: VendorDirectoryItem) => row.phone || "—" },
    { key: "account", header: "Account Number", render: (row: VendorDirectoryItem) => row.accountNumber || "—" },
    {
      key: "totalPaid",
      header: "Total Paid",
      render: (row: VendorDirectoryItem) => <span className="font-medium">{formatNaira(row.totalPaid)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (row: VendorDirectoryItem) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-7 whitespace-nowrap px-2 text-xs"
            disabled={Boolean(payingBillId) || getPayableBills(row).length === 0}
            title={getPayableBills(row).length === 0 ? "This vendor has no outstanding bills." : undefined}
            onClick={(event) => {
              event.stopPropagation();
              setPayoutVendorId(row.id);
            }}
          >
            <Banknote size={14} aria-hidden="true" />
            Pay now
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(event) => {
              event.stopPropagation();
              setDetailVendorId(row.id);
            }}
            aria-label={`View vendor ${row.businessName}`}
          >
            <Eye size={14} aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(event) => {
              event.stopPropagation();
              openEditModal(row);
            }}
            aria-label={`Edit vendor ${row.businessName}`}
          >
            <Pencil size={14} aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive"
            onClick={(event) => {
              event.stopPropagation();
              void handleDeleteVendor(row);
            }}
            aria-label={`Delete vendor ${row.businessName}`}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <div className="page-enter space-y-6">
        {settingsQuery.error ? (
          <div className="rounded-xl border border-[#F8C9C9] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B42318]">
            {getErrorMessage(settingsQuery.error, "We could not load your workspace.")}
          </div>
        ) : null}

        {vendorsQuery.error ? (
          <div className="rounded-xl border border-[#F8C9C9] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B42318]">
            {getErrorMessage(vendorsQuery.error, "We could not load your vendors right now.")}
          </div>
        ) : null}

        {!businessId && !isSettingsLoading ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            Your workspace is still being prepared. Vendors will appear here once the business record is available.
          </div>
        ) : null}

        {starterVendorLimit ? (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
            Starter includes up to 3 vendors. {allVendors.length}/3 used.
            {vendorLimitReached ? " Upgrade your plan to add more vendors." : ""}
          </div>
        ) : null}

        <DirectorySpreadsheetTools
          columns={vendorSpreadsheetColumns}
          importTemplate={vendorImportTemplate}
          paidAccess={workspaceSubscription.entitlements.canAccessPaidFeatures}
          rows={allVendors}
          title="Vendor CSV import / export"
          onImport={handleImportVendors}
        />

        {detailVendor ? (
          <div className="space-y-6">
            <Button variant="ghost" onClick={() => setDetailVendorId(null)} className="mb-2">
              ← Back to Vendors
            </Button>
            <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
              <div className="flex flex-col items-start gap-4 sm:flex-row">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
                  {detailVendor.businessName[0]}
                </div>
                <div className="flex-1">
                  <h2 className="text-lg font-bold text-foreground">{detailVendor.businessName}</h2>
                  <p className="text-sm text-muted-foreground">{detailVendor.contactName || "No contact name"}</p>
                  <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted-foreground">
                    <span>{detailVendor.email || "No email"}</span>
                    <span>{detailVendor.phone || "No phone"}</span>
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {(detailVendor.bankName || "No bank") + " — " + (detailVendor.accountNumber || "No account number")}
                  </div>
                  {detailVendor.accountName ? (
                    <div className="mt-1 text-sm text-muted-foreground">{detailVendor.accountName}</div>
                  ) : null}
                  {detailVendor.notes ? <p className="mt-2 text-sm text-muted-foreground">{detailVendor.notes}</p> : null}
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Total Paid</p>
                  <p className="text-xl font-bold text-foreground">{formatNaira(detailVendor.totalPaid)}</p>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h3 className="font-semibold text-foreground">Transaction History</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Transaction history for vendor {detailVendor.businessName}</caption>
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th scope="col" className="table-header px-4 py-3 text-left">Bill #</th>
                      <th scope="col" className="table-header px-4 py-3 text-left">Date</th>
                      <th scope="col" className="table-header px-4 py-3 text-left">Amount</th>
                      <th scope="col" className="table-header px-4 py-3 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailVendor.bills.map((bill, index) => (
                      <tr key={bill.id} className={`border-b border-border last:border-0 ${index % 2 === 1 ? "bg-muted/10" : ""}`}>
                        <td className="px-4 py-3 font-medium">{bill.billNumber}</td>
                        <td className="px-4 py-3">{bill.billDate}</td>
                        <td className="px-4 py-3 font-medium">{formatNaira(bill.amount)}</td>
                        <td className="px-4 py-3">
                          <StatusBadge variant={billStatusVariant(bill.status)}>{billStatusLabel(bill.status)}</StatusBadge>
                        </td>
                      </tr>
                    ))}
                    {detailVendor.bills.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                          No transactions yet
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {modalOpen ? (
              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6 xl:p-8">
                <div className="sticky top-0 z-20 -mx-5 border-b border-border bg-card/95 px-5 pb-5 pt-4 backdrop-blur supports-[backdrop-filter]:bg-card/90 sm:-mx-6 sm:px-6 xl:static xl:mx-0 xl:bg-transparent xl:px-0 xl:pt-0 xl:backdrop-blur-0">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-secondary">Vendor workspace</p>
                    <div>
                      <h2 className="text-2xl font-bold text-foreground">
                        {editingVendorId ? "Edit Vendor" : "Add Vendor"}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        Manage vendor contacts and payout details for bills and payable workflows.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 xl:hidden">
                    {vendorStepOrder.map((step, index) => {
                      const stepIndex = vendorStepOrder.indexOf(step);
                      const activeStepIndex = vendorStepOrder.indexOf(formStep);
                      const isActive = formStep === step;
                      const isComplete = stepIndex < activeStepIndex;
                      const canJump = stepIndex <= activeStepIndex + 1;

                      return (
                        <div key={step} className="flex min-w-0 flex-1 items-center">
                          <button
                            type="button"
                            onClick={() => goToVendorStep(step)}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                              isActive
                                ? "bg-primary text-primary-foreground"
                                : isComplete
                                  ? "bg-secondary/15 text-secondary"
                                  : "bg-muted text-muted-foreground"
                            }`}
                            aria-current={isActive ? "step" : undefined}
                            aria-label={`Go to step ${vendorStepMeta[step].index}: ${vendorStepMeta[step].description}`}
                            disabled={!canJump && !isComplete}
                          >
                            {vendorStepMeta[step].index}
                          </button>
                          {index < vendorStepOrder.length - 1 ? (
                            <div
                              className={`mx-2 h-[2px] min-w-0 flex-1 rounded-full ${
                                stepIndex < activeStepIndex ? "bg-primary/40" : "bg-border"
                              }`}
                              aria-hidden="true"
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  <div className="hidden gap-2 xl:grid xl:grid-cols-2">
                    {vendorStepOrder.map((step) => {
                      const stepIndex = vendorStepOrder.indexOf(step);
                      const activeStepIndex = vendorStepOrder.indexOf(formStep);
                      const isActive = formStep === step;
                      const isComplete = stepIndex < activeStepIndex;
                      const canJump = stepIndex <= activeStepIndex + 1;

                      return (
                        <button
                          key={step}
                          type="button"
                          onClick={() => goToVendorStep(step)}
                          className={`rounded-2xl border px-4 py-3 text-left transition-all ${
                            isActive
                              ? "border-primary bg-primary text-primary-foreground shadow-sm"
                              : isComplete
                                ? "border-secondary/30 bg-secondary/10 hover:border-secondary/50"
                                : "border-border bg-background hover:border-primary/30"
                          }`}
                          aria-current={isActive ? "step" : undefined}
                          disabled={!canJump && !isComplete}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${isActive ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                                Step {vendorStepMeta[step].index}
                              </p>
                              <p className={`mt-1 text-sm font-semibold ${isActive ? "text-primary-foreground" : "text-foreground"}`}>
                                {vendorStepMeta[step].title}
                              </p>
                              <p className={`text-sm ${isActive ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                                {vendorStepMeta[step].description}
                              </p>
                            </div>
                            <div
                              className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-full border ${
                                isActive
                                  ? "border-primary-foreground/40 bg-primary-foreground/10"
                                  : isComplete
                                    ? "border-secondary/30 bg-secondary/10 text-secondary"
                                    : "border-border bg-background text-muted-foreground"
                              }`}
                            >
                              {isComplete ? <CheckCircle2 className="h-4 w-4" /> : <span className="text-xs font-semibold">{vendorStepMeta[step].index}</span>}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="space-y-4">
                    {formStep === "business" ? (
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor="vendor-business-name">Business Name</Label>
                          <Input
                            {...getFormFieldAriaProps({
                              error: formErrors.businessName,
                              id: "vendor-business-name",
                              required: true,
                            })}
                            value={form.businessName}
                            onChange={(event) => {
                              clearFormError("businessName");
                              setForm((current) => ({ ...current, businessName: event.target.value }));
                            }}
                            className={`rounded-lg ${formErrors.businessName ? inputErrorClassName : ""}`}
                          />
                          {formErrors.businessName ? (
                            <p id="vendor-business-name-error" className={inlineErrorClassName} role="alert">
                              {formErrors.businessName}
                            </p>
                          ) : null}
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="vendor-contact-name">Contact Name</Label>
                          <Input
                            id="vendor-contact-name"
                            value={form.contactName}
                            onChange={(event) => setForm((current) => ({ ...current, contactName: event.target.value }))}
                            className="rounded-lg"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="vendor-phone">Phone</Label>
                          <Input
                            {...getFormFieldAriaProps({
                              error: formErrors.phone,
                              id: "vendor-phone",
                            })}
                            id="vendor-phone"
                            type="tel"
                            inputMode="tel"
                            pattern="[+0-9 ()\\-]+"
                            value={form.phone}
                            onChange={(event) => {
                              clearFormError("phone");
                              setForm((current) => ({ ...current, phone: limitPhoneInput(event.target.value) }));
                            }}
                            className={`rounded-lg ${formErrors.phone ? inputErrorClassName : ""}`}
                            placeholder={phonePlaceholder}
                          />
                          <p className="text-xs text-muted-foreground">Enter 11 local digits (0801 234 5678) or the equivalent international format ({phonePlaceholder}).</p>
                          {formErrors.phone ? (
                            <p id="vendor-phone-error" className={inlineErrorClassName} role="alert">
                              {formErrors.phone}
                            </p>
                          ) : null}
                        </div>
                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor="vendor-email">Email</Label>
                          <Input
                            {...getFormFieldAriaProps({
                              error: formErrors.email,
                              id: "vendor-email",
                            })}
                            type="email"
                            value={form.email}
                            onChange={(event) => {
                              clearFormError("email");
                              setForm((current) => ({ ...current, email: event.target.value }));
                            }}
                            className={`rounded-lg ${formErrors.email ? inputErrorClassName : ""}`}
                          />
                          {formErrors.email ? (
                            <p id="vendor-email-error" className={inlineErrorClassName} role="alert">
                              {formErrors.email}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2 md:col-span-2">
                          <Label>Bank Name</Label>
                          <BankDirectorySelect
                            allowClear
                            banks={banksQuery.data ?? []}
                            disabled={banksQuery.isLoading}
                            id="vendor-bank"
                            payoutOnly
                            placeholder={banksQuery.isLoading ? "Loading banks…" : "Search or select bank"}
                            value={form.bankId}
                            onValueChange={(value) => setForm((current) => value
                              ? { ...current, bankId: value }
                              : { ...current, bankId: "", bankName: "" })}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="vendor-account-number">Account Number</Label>
                          <Input
                            {...getFormFieldAriaProps({
                              error: formErrors.accountNumber,
                              id: "vendor-account-number",
                            })}
                            value={form.accountNumber}
                            onChange={(event) => {
                              clearFormError("accountNumber");
                              setForm((current) => ({ ...current, accountNumber: event.target.value }));
                            }}
                            className={`rounded-lg ${formErrors.accountNumber ? inputErrorClassName : ""}`}
                          />
                          {formErrors.accountNumber ? (
                            <p id="vendor-account-number-error" className={inlineErrorClassName} role="alert">
                              {formErrors.accountNumber}
                            </p>
                          ) : null}
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="vendor-account-name">Account Name</Label>
                          <Input
                            id="vendor-account-name"
                            value={form.accountName}
                            onChange={(event) => setForm((current) => ({ ...current, accountName: event.target.value }))}
                            className="rounded-lg"
                          />
                        </div>
                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor="vendor-notes">Notes</Label>
                          <Textarea
                            id="vendor-notes"
                            value={form.notes}
                            onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                            className="min-h-[140px] rounded-lg"
                          />
                        </div>
                      </div>
                    )}

                    <div className="sticky bottom-0 z-20 flex flex-col gap-4 border-t border-border bg-card/95 pt-5 backdrop-blur">
                      <div className="xl:hidden">
                        <p className="text-sm font-semibold text-foreground">
                          Step {vendorStepMeta[formStep].index}: {vendorStepMeta[formStep].title}
                        </p>
                        <p className="text-sm text-muted-foreground">{vendorStepMeta[formStep].description}</p>
                      </div>
                      <div
                        className={`rounded-xl border px-4 py-3 text-sm ${
                          hasTriedVendorStepAdvance && Object.values(currentVendorStepErrors).some(Boolean)
                            ? "border-destructive/20 bg-destructive/5 text-destructive"
                            : "border-border bg-muted/20 text-muted-foreground"
                        }`}
                        role="status"
                      >
                        {currentVendorStepMessage}
                      </div>
                      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                        <div className="flex gap-3">
                        {formStep === "payout" ? (
                          <Button variant="outline" className="rounded-xl px-4" onClick={() => goToVendorStep("business")} disabled={isMutating}>
                            <ArrowLeft className="h-4 w-4" />
                            Back
                          </Button>
                        ) : null}
                        {formStep === "business" ? (
                          <Button variant="outline" className="rounded-xl px-4" onClick={() => goToVendorStep("payout")} disabled={isMutating}>
                            Continue to Payout
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        ) : null}
                      </div>
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <Button variant="ghost" className="rounded-lg" onClick={closeModal} disabled={isMutating}>
                          Cancel
                        </Button>
                        <Button className="rounded-lg btn-press" onClick={() => void handleSaveVendor()} disabled={isMutating}>
                          {isMutating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          {editingVendorId ? "Save Changes" : "Add Vendor"}
                        </Button>
                      </div>
                      </div>
                    </div>
                  </div>

                  <aside className="rounded-2xl border border-border bg-muted/20 p-5">
                    <h3 className="text-base font-semibold text-foreground">Quick summary</h3>
                    <div className="mt-4 space-y-3 text-sm">
                      <div>
                        <p className="text-muted-foreground">Business</p>
                        <p className="font-medium text-foreground">{form.businessName || "Not set yet"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Primary contact</p>
                        <p className="font-medium text-foreground">{form.contactName || form.email || "Not set yet"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Bank readiness</p>
                        <p className="font-medium text-foreground">
                          {formBankLabel && form.accountNumber ? "Payout details captured" : "Payout details pending"}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Current step</p>
                        <p className="font-medium text-foreground">
                          {formStep === "business" ? "Business and contact" : "Payout and notes"}
                        </p>
                      </div>
                    </div>
                  </aside>
                </div>
              </section>
            ) : null}

            <DataPage
              title="Vendors"
              actionLabel={modalOpen ? "Close Form" : "+ Add Vendor"}
              onAction={modalOpen ? closeModal : openCreateModal}
              actionDisabled={!modalOpen && vendorLimitReached}
              actionTitle={!modalOpen && vendorLimitReached ? "Starter allows up to 3 vendors. Upgrade to add more." : undefined}
              tabs={tabs}
              activeTab={tab}
              onTabChange={setTab}
              columns={columns}
              data={filtered}
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Vendor name, email, or contact"
              toolbarSlot={
                starterVendorLimit ? null : (
                  <AdvancedFilter
                    definitions={advancedFilterDefinitions}
                    state={advancedFilters}
                    onChange={setAdvancedFilters}
                    storageKey="vendors"
                  />
                )
              }
              emptyTitle="No vendors found"
              emptyDescription="Add your first vendor to manage payables."
              onRowClick={(vendor) => setDetailVendorId(vendor.id)}
              isLoading={isSettingsLoading || isVendorsLoading}
            />
          </div>
        )}
      </div>
      <Dialog
        open={Boolean(payoutVendor)}
        onOpenChange={(open) => {
          if (!open && !payingBillId) {
            setPayoutVendorId(null);
          }
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Pay {payoutVendor?.businessName}</DialogTitle>
            <DialogDescription>
              Choose an outstanding bill. The amount due is reserved from your workspace funding balance, then sent through Paystack to this vendor’s saved bank account. Paystack must also have enough available transfer balance to cover the payout and its fee.
            </DialogDescription>
          </DialogHeader>

          {payoutVendor && banksQuery.isLoading ? (
            <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              Checking the vendor’s saved bank details…
            </p>
          ) : null}

          {payoutVendor && banksQuery.error ? (
            <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              We could not verify the vendor’s bank details. Refresh this page and try again.
            </p>
          ) : null}

          {payoutVendor && !banksQuery.isLoading && !banksQuery.error && !payoutVendorBankReady ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
              <p>
                Add this vendor’s account number and select a bank with a verified transfer code before paying.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setPayoutVendorId(null);
                  openEditModal(payoutVendor);
                }}
              >
                Edit vendor payout details
              </Button>
            </div>
          ) : null}

          <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
            {payoutVendorBills.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                This vendor has no unpaid bills with an amount due.
              </div>
            ) : (
              payoutVendorBills.map((bill) => (
                <div
                  key={bill.id}
                  className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">Bill {bill.billNumber}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {bill.dueDate ? `Due ${bill.dueDate} · ` : "No due date · "}
                      {billStatusLabel(bill.status)}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Amount due <span className="font-semibold text-foreground">{formatNaira(bill.amountDue)}</span>
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="shrink-0"
                    disabled={!payoutVendorBankReady || Boolean(payingBillId) || banksQuery.isLoading || Boolean(banksQuery.error)}
                    onClick={() => void handlePayVendorBill(bill)}
                  >
                    {payingBillId === bill.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {payingBillId === bill.id ? "Paying..." : "Pay now"}
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default VendorsPage;
