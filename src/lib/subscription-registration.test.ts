import { describe, expect, it } from "vitest";
import { getEmailConfirmationRedirect } from "./subscription-registration";

describe("email confirmation signup redirect", () => {
  it("carries a paid signup plan to the dashboard", () => {
    const redirect = getEmailConfirmationRedirect({
      origin: "https://moniger.net",
      plan: "business",
      redirectTo: "https://moniger.net/dashboard?source=signup",
    });

    expect(redirect).toBe("https://moniger.net/dashboard?source=signup&email_confirmed=1&signup_plan=business");
  });

  it("does not carry a paid plan for Starter", () => {
    const redirect = getEmailConfirmationRedirect({
      origin: "https://moniger.net",
      plan: "starter",
      redirectTo: "https://moniger.net/dashboard?signup_plan=growth",
    });

    expect(redirect).toBe("https://moniger.net/dashboard?email_confirmed=1");
  });

  it.each([
    "https://attacker.example/collect",
    "//attacker.example/collect",
    "javascript:alert(1)",
    "%252F%252Fattacker.example/collect",
  ])("replaces an unsafe confirmation redirect with the workspace dashboard for %s", (redirectTo) => {
    expect(getEmailConfirmationRedirect({
      origin: "https://moniger.net",
      plan: "growth",
      redirectTo,
    })).toBe("https://moniger.net/dashboard?email_confirmed=1&signup_plan=growth");
  });

  it("preserves a same-origin absolute redirect", () => {
    expect(getEmailConfirmationRedirect({
      origin: "https://moniger.net",
      plan: "starter",
      redirectTo: "https://moniger.net/accept-invite?token=one-time",
    })).toBe("https://moniger.net/accept-invite?token=one-time&email_confirmed=1");
  });

  it("uses a non-routable safe fallback if the configured origin is invalid", () => {
    expect(getEmailConfirmationRedirect({
      origin: "not a valid origin",
      plan: "starter",
      redirectTo: "https://attacker.example/collect",
    })).toBe("https://moniger.invalid/dashboard");
  });
});
