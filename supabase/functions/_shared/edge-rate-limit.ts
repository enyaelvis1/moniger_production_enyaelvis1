type EdgeRateLimitResult = {
  allowed?: boolean;
  retry_after_seconds?: number;
};

type EdgeRateLimitOptions = {
  actorKey?: string | null;
  adminClient: unknown;
  corsHeaders: HeadersInit;
  maxRequests: number;
  request: Request;
  scope: string;
  windowSeconds: number;
};

export const enforceRequestBodyLimit = async ({
  corsHeaders,
  maxBytes,
  request,
}: {
  corsHeaders: HeadersInit;
  maxBytes: number;
  request: Request;
}): Promise<Response | null> => {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return new Response(JSON.stringify({ error: "Request body is too large." }), {
      status: 413,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return null;
};

const getRequestSubject = (request: Request) => {
  const address = request.headers.get("cf-connecting-ip")?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return address ? `ip:${address}` : "ip:unavailable";
};

const hashSubject = async (subject: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(subject));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
};

export const enforceEdgeRateLimit = async ({
  actorKey,
  adminClient,
  corsHeaders,
  maxRequests,
  request,
  scope,
  windowSeconds,
}: EdgeRateLimitOptions): Promise<Response | null> => {
  const client = adminClient as {
    rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  };
  const subject = actorKey ? `actor:${actorKey}` : getRequestSubject(request);

  try {
    const { data, error } = await client.rpc("consume_edge_function_rate_limit", {
      p_max_requests: maxRequests,
      p_scope: scope,
      p_subject: await hashSubject(subject),
      p_window_seconds: windowSeconds,
    });

    if (error) {
      console.error("edge rate limit check failed", { scope });
      return new Response(JSON.stringify({ error: "This service is temporarily unavailable. Please try again shortly." }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const result = Array.isArray(data) ? data[0] as EdgeRateLimitResult | undefined : undefined;
    if (!result || typeof result.allowed !== "boolean") {
      console.error("edge rate limit check returned no decision", { scope });
      return new Response(JSON.stringify({ error: "This service is temporarily unavailable. Please try again shortly." }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (result.allowed) {
      return null;
    }

    const retryAfter = Math.max(1, Math.ceil(Number(result.retry_after_seconds) || windowSeconds));
    return new Response(JSON.stringify({ error: "Too many requests. Please wait and try again." }), {
      status: 429,
      headers: {
        ...corsHeaders,
        "Access-Control-Expose-Headers": "Retry-After",
        "Content-Type": "application/json",
        "Retry-After": String(retryAfter),
      },
    });
  } catch {
    console.error("edge rate limit check failed", { scope });
    return new Response(JSON.stringify({ error: "This service is temporarily unavailable. Please try again shortly." }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
};
