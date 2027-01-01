import { describe, expect, it } from "vitest";
import { getPaystackCheckoutUrl } from "./paystack-checkout-url";

describe("getPaystackCheckoutUrl", () => {
  it("accepts a secure Paystack Checkout URL", () => {
    expect(getPaystackCheckoutUrl("https://checkout.paystack.com/abc123")).toBe(
      "https://checkout.paystack.com/abc123",
    );
  });

  it.each([
    "http://checkout.paystack.com/abc123",
    "https://checkout.paystack.com.attacker.example/abc123",
    "https://attacker.example/abc123",
    "https://attacker.example@checkout.paystack.com/abc123",
    "javascript:alert(1)",
    "https://checkout.paystack.com/",
    null,
  ])("rejects an unsafe checkout URL: %s", (value) => {
    expect(() => getPaystackCheckoutUrl(value)).toThrow("Paystack returned an invalid checkout link.");
  });
});
