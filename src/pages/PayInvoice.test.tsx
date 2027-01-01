import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PayInvoicePage from "./PayInvoice";

const { fetchPublicInvoicePaymentDetailsMock } = vi.hoisted(() => ({
  fetchPublicInvoicePaymentDetailsMock: vi.fn(),
}));

vi.mock("@/lib/paystack-payments", () => ({
  fetchPublicInvoicePaymentDetails: fetchPublicInvoicePaymentDetailsMock,
  initializeInvoicePayment: vi.fn(),
}));

describe("PayInvoicePage", () => {
  beforeEach(() => {
    fetchPublicInvoicePaymentDetailsMock.mockReset();
  });

  it("clears loading placeholders and avoids showing a zero balance when a payment link is invalid", async () => {
    fetchPublicInvoicePaymentDetailsMock.mockRejectedValue(new Error("This payment link is invalid."));

    render(
      <MemoryRouter initialEntries={["/pay/invalid-token"]}>
        <Routes>
          <Route path="/pay/:paymentToken" element={<PayInvoicePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("This payment link is invalid.");
    expect(screen.queryByText("Loading...", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("₦0.00", { exact: true })).not.toBeInTheDocument();
    expect(screen.getAllByText("Unavailable")).toHaveLength(3);
  });
});
