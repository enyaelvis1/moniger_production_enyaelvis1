const PAYSTACK_CHECKOUT_ORIGIN = "https://checkout.paystack.com";

export const getPaystackCheckoutUrl = (value: unknown): string => {
  if (typeof value !== "string") {
    throw new Error("Paystack returned an invalid checkout link.");
  }

  let checkoutUrl: URL;
  try {
    checkoutUrl = new URL(value);
  } catch {
    throw new Error("Paystack returned an invalid checkout link.");
  }

  if (
    checkoutUrl.origin !== PAYSTACK_CHECKOUT_ORIGIN ||
    checkoutUrl.protocol !== "https:" ||
    checkoutUrl.username ||
    checkoutUrl.password ||
    checkoutUrl.pathname === "/"
  ) {
    throw new Error("Paystack returned an invalid checkout link.");
  }

  return checkoutUrl.toString();
};
