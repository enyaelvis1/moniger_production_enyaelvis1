import { describe, expect, it, vi } from "vitest";
import { enforceEdgeRateLimit, enforceRequestBodyLimit, isJsonRecord, logSafeEdgeError } from "../../supabase/functions/_shared/edge-rate-limit.ts";

describe("edge function rate limits", () => {
  it.each([
    ["plain object", { action: "read" }, true],
    ["null", null, false],
    ["array", [], false],
    ["string", "payload", false],
    ["number", 3, false],
  ])("classifies a %s as a JSON object correctly", (_label, value, expected) => {
    expect(isJsonRecord(value)).toBe(expected);
  });

  it("logs only safe error metadata and omits the raw exception message", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      logSafeEdgeError("payment processing failed", Object.assign(new Error("private email and bearer token"), {
        code: "42501",
        status: 403,
      }));

      expect(log).toHaveBeenCalledWith("payment processing failed", {
        name: "Error",
        code: "42501",
        status: 403,
      });
      expect(JSON.stringify(log.mock.calls)).not.toContain("private email and bearer token");
    } finally {
      log.mockRestore();
    }
  });

  it("allows a request when the atomic RPC says it is within the limit", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
    const response = await enforceEdgeRateLimit({
      adminClient: { rpc },
      corsHeaders: {},
      maxRequests: 5,
      request: new Request("https://example.test/functions/v1/contact-message", { headers: { "cf-connecting-ip": "192.0.2.5" } }),
      scope: "contact-message",
      windowSeconds: 3600,
    });

    expect(response).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_edge_function_rate_limit", expect.objectContaining({ p_scope: "contact-message", p_max_requests: 5 }));
  });

  it("returns 429 and Retry-After when the request is over the limit", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ allowed: false, retry_after_seconds: 37 }], error: null });
    const response = await enforceEdgeRateLimit({
      adminClient: { rpc },
      corsHeaders: {},
      maxRequests: 5,
      request: new Request("https://example.test/functions/v1/contact-message"),
      scope: "contact-message",
      windowSeconds: 3600,
    });

    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("37");
  });

  it("fails closed when the rate-limit service is unavailable", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: new Error("database unavailable") });
    const response = await enforceEdgeRateLimit({
      adminClient: { rpc },
      corsHeaders: {},
      maxRequests: 5,
      request: new Request("https://example.test/functions/v1/contact-message"),
      scope: "contact-message",
      windowSeconds: 3600,
    });

    expect(response?.status).toBe(503);
  });

  it("rejects oversized request bodies before parsing", async () => {
    const response = await enforceRequestBodyLimit({
      corsHeaders: {},
      maxBytes: 8,
      request: new Request("https://example.test/functions/v1/contact-message", {
        headers: { "content-length": "9" },
        method: "POST",
      }),
    });

    expect(response?.status).toBe(413);
  });

  it("rejects oversized streamed bodies when content-length is absent", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("12345"));
        controller.enqueue(new TextEncoder().encode("67890"));
        controller.close();
      },
    });
    const request = new Request("https://example.test/functions/v1/contact-message", {
      body,
      method: "POST",
      duplex: "half",
    } as RequestInit & { duplex: "half" });

    const response = await enforceRequestBodyLimit({ corsHeaders: {}, maxBytes: 8, request });

    expect(response?.status).toBe(413);
    await expect(request.text()).resolves.toBe("1234567890");
  });

  it("allows a streamed body exactly at the configured limit and preserves it for parsing", async () => {
    const request = new Request("https://example.test/functions/v1/contact-message", {
      body: "12345678",
      method: "POST",
    });

    const response = await enforceRequestBodyLimit({ corsHeaders: {}, maxBytes: 8, request });

    expect(response).toBeNull();
    await expect(request.text()).resolves.toBe("12345678");
  });

  it("rejects malformed content-length headers", async () => {
    const response = await enforceRequestBodyLimit({
      corsHeaders: {},
      maxBytes: 8,
      request: new Request("https://example.test/functions/v1/contact-message", {
        body: "{}",
        headers: { "content-length": "NaN" },
        method: "POST",
      }),
    });

    expect(response?.status).toBe(400);
  });

  it("rejects non-JSON request bodies for JSON endpoints", async () => {
    const response = await enforceRequestBodyLimit({
      corsHeaders: {},
      maxBytes: 128,
      request: new Request("https://example.test/functions/v1/contact-message", {
        body: "{}",
        headers: { "content-type": "text/plain" },
        method: "POST",
      }),
      requireJson: true,
    });

    expect(response?.status).toBe(415);
  });

  it("accepts JSON media types with parameters and vendor suffixes", async () => {
    const response = await enforceRequestBodyLimit({
      corsHeaders: {},
      maxBytes: 128,
      request: new Request("https://example.test/functions/v1/contact-message", {
        body: "{}",
        headers: { "content-type": "application/problem+json; charset=utf-8" },
        method: "POST",
      }),
      requireJson: true,
    });

    expect(response).toBeNull();
  });

  it("fails closed with 503 when the atomic limiter returns an invalid decision", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ allowed: "yes" }], error: null });
    const response = await enforceEdgeRateLimit({
      adminClient: { rpc },
      corsHeaders: {},
      maxRequests: 2,
      request: new Request("https://example.test/functions/v1/contact-message"),
      scope: "contact-message",
      windowSeconds: 60,
    });

    expect(response?.status).toBe(503);
  });

  it("hashes actor subjects before sending them to the database", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ allowed: true }], error: null });
    await enforceEdgeRateLimit({
      actorKey: "workspace-123:user-456",
      adminClient: { rpc },
      corsHeaders: {},
      maxRequests: 5,
      request: new Request("https://example.test/functions/v1/workspace-payout-execution"),
      scope: "workspace-payout-execution:request",
      windowSeconds: 60,
    });

    const subject = rpc.mock.calls[0][1].p_subject;
    expect(subject).not.toContain("workspace-123");
    expect(subject).toMatch(/^[a-f0-9]{64}$/);
  });

  it("ignores caller-controlled forwarding headers when a trusted Cloudflare IP is present", async () => {
    const firstRpc = vi.fn().mockResolvedValue({ data: [{ allowed: true }], error: null });
    const secondRpc = vi.fn().mockResolvedValue({ data: [{ allowed: true }], error: null });
    const options = {
      corsHeaders: {},
      maxRequests: 5,
      scope: "contact-message",
      windowSeconds: 60,
    };

    await enforceEdgeRateLimit({
      ...options,
      adminClient: { rpc: firstRpc },
      request: new Request("https://example.test", { headers: { "cf-connecting-ip": "192.0.2.10", "x-forwarded-for": "198.51.100.8" } }),
    });
    await enforceEdgeRateLimit({
      ...options,
      adminClient: { rpc: secondRpc },
      request: new Request("https://example.test", { headers: { "cf-connecting-ip": "192.0.2.10", "x-forwarded-for": "203.0.113.7" } }),
    });

    expect(firstRpc.mock.calls[0][1].p_subject).toBe(secondRpc.mock.calls[0][1].p_subject);
  });
});
