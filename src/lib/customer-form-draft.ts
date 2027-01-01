export type CustomerFormDraftSource = {
  accountName: string;
  accountNumber: string;
  bankId: string;
  bankName: string;
  businessName: string;
  cityState: string;
  email: string;
  name: string;
  notes: string;
  phone: string;
  streetAddress: string;
};

export type CustomerFormDraft = Pick<
  CustomerFormDraftSource,
  "businessName" | "cityState" | "email" | "name" | "notes" | "phone" | "streetAddress"
>;

export const getCustomerFormDraft = (form: CustomerFormDraftSource): CustomerFormDraft => ({
  businessName: form.businessName,
  cityState: form.cityState,
  email: form.email,
  name: form.name,
  notes: form.notes,
  phone: form.phone,
  streetAddress: form.streetAddress,
});
