import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

type EndpointContract = {
  accessGuard: RegExp;
  name: string;
  rateGuard: RegExp;
};

const contracts: EndpointContract[] = [
  { name: "account-security-recovery", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "admin-console", accessGuard: /\.from\("admin_users"\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "auth-email", accessGuard: /bumpRateLimitWindow\(/, rateGuard: /PASSWORD_RESET_(EMAIL|IP)_MAX_ATTEMPTS/ },
  { name: "contact-message", accessGuard: /honeypot|contact_messages/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "paystack-payments", accessGuard: /fetchInvoiceContextByPaymentToken/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "paystack-webhook", accessGuard: /verifyWebhookSignature\(/, rateGuard: /webhookEventResponse|platform_webhook_events/ },
  { name: "public-content", accessGuard: /contentType|public_content/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "public-site-config", accessGuard: /billing_catalog/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "signup-alert", accessGuard: /verifySignupAlertSignature\(/, rateGuard: /consume_signup_alert_nonce/ },
  { name: "subscription-renewal-automation", accessGuard: /receivedSecret !== cronSecret/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-digest-automation", accessGuard: /headerSecret.*digestCronSecret|digestCronSecret.*headerSecret/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-email-delivery", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-payout-execution", accessGuard: /auth\.getUser\(\)|providedSecret !== cronSecret/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-payout-routing", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-subscriptions", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
  { name: "workspace-wallet-funding", accessGuard: /auth\.getUser\(\)/, rateGuard: /enforceEdgeRateLimit\(/ },
];

const getFunctionSource = (name: string) =>
  readFileSync(resolve(process.cwd(), "supabase/functions", name, "index.ts"), "utf8");

describe("Supabase Edge Function security contracts", () => {
  it.each(contracts)("$name has a method guard, bounded body, and its expected access and abuse controls", ({ name, accessGuard, rateGuard }) => {
    const source = getFunctionSource(name);
    const handler = source.slice(source.indexOf("Deno.serve("));
    const methodGuardIndex = handler.indexOf('request.method !== "POST"');
    const bodyGuardIndex = handler.indexOf("enforceRequestBodyLimit(");
    const jsonParserIndex = handler.indexOf("request.json()");
    const textParserIndex = handler.indexOf("request.text()");
    const bodyParserIndex = [jsonParserIndex, textParserIndex].filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? -1;

    expect(handler).toContain("Deno.serve(");
    expect(methodGuardIndex).toBeGreaterThan(-1);
    expect(bodyGuardIndex).toBeGreaterThan(methodGuardIndex);
    expect(bodyParserIndex === -1 || bodyGuardIndex < bodyParserIndex).toBe(true);
    expect(handler).toMatch(/maxBytes:\s*[\d_]+/);
    expect(handler).toMatch(accessGuard);
    expect(handler).toMatch(rateGuard);
    if (bodyParserIndex >= 0) expect(handler.slice(bodyGuardIndex, bodyParserIndex)).toContain("requireJson: true");
  });

  it("has a bounded password-reset email field", () => {
    expect(getFunctionSource("auth-email")).toMatch(/email\.length > 254/);
  });

  it("bounds signed signup-alert nonce and signature fields", () => {
    const source = getFunctionSource("signup-alert");
    expect(source).toMatch(/nonce\.length > 128/);
    expect(source).toMatch(/signature\.length > 256/);
  });

  it("uses the shared atomic limiter for outgoing bill and scheduled payout requests", () => {
    const source = getFunctionSource("workspace-payout-execution");
    expect(source).toContain('scope: `workspace-payout-execution:${payload.action}`');
    expect(source).toContain("maxRequests: isPayoutInitiation ? MAX_PAYOUT_REQUESTS_PER_MINUTE : 20");
    expect(source).toContain('scope: "workspace-payout-execution:cron"');
    expect(source).toContain("maxRequests: 2");
  });

  it("classifies admin actions through the tested read-only allowlist", () => {
    const source = getFunctionSource("admin-console");
    expect(source).toContain("isHighImpactAdminAction(requestBody.action)");
    expect(source).toContain("maxRequests: highImpactAction ? 12 : 90");
  });

  it("keeps the rate-limit database state private and its RPC atomic", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/20261227130000_add_edge_function_rate_limits.sql"), "utf8");
    expect(migration).toMatch(/primary key\s*\(scope, subject_hash\)/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/revoke all on table[\s\S]*?from public, anon, authenticated/i);
    expect(migration).toMatch(/on conflict \(scope, subject_hash\) do update/i);
    expect(migration).toMatch(/grant execute on function[\s\S]*?to service_role/i);
    expect(migration).not.toMatch(/grant execute on function[\s\S]*?to anon|grant execute on function[\s\S]*?to authenticated/i);
  });

  it("covers every deployed function directory except shared modules", () => {
    const config = readFileSync(resolve(process.cwd(), "supabase/config.toml"), "utf8");
    const configuredFunctions = [...config.matchAll(/^\[functions\.([\w-]+)\]/gm)].map((match) => match[1]);
    expect(new Set(contracts.map(({ name }) => name))).toEqual(new Set(configuredFunctions));
  });
});
