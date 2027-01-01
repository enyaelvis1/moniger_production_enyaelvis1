import { describe, expect, it } from "vitest";
import { getCustomerFormDraft } from "@/lib/customer-form-draft";

describe("customer form drafts", () => {
  it("keeps bank account details out of session draft data", () => {
    const draft = getCustomerFormDraft({
      accountName: "Customer Name",
      accountNumber: "0123456789",
      bankId: "bank-123",
      bankName: "Example Bank",
      businessName: "Customer Limited",
      cityState: "Lagos",
      email: "customer@example.com",
      name: "Customer Name",
      notes: "Invoice contact",
      phone: "+2348000000000",
      streetAddress: "Lagos",
    });

    expect(draft).toEqual({
      businessName: "Customer Limited",
      cityState: "Lagos",
      email: "customer@example.com",
      name: "Customer Name",
      notes: "Invoice contact",
      phone: "+2348000000000",
      streetAddress: "Lagos",
    });
    expect(JSON.stringify(draft)).not.toContain("0123456789");
    expect(JSON.stringify(draft)).not.toContain("accountNumber");
    expect(JSON.stringify(draft)).not.toContain("bankId");
  });
});
