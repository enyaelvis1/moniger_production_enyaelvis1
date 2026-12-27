import { describe, expect, it, vi } from "vitest";
import { enforceEdgeRateLimit, enforceRequestBodyLimit } from "../../supabase/functions/_shared/edge-rate-limit.ts";

describe("edge function rate limits", () => {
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
});
