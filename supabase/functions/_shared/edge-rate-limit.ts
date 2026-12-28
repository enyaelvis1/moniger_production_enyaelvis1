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

export const isJsonRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const logSafeEdgeError = (context: string, error: unknown) => {
  const value = typeof error === "object" && error !== null ? error as Record<string, unknown> : {};
  const errorName = error instanceof Error ? error.name : typeof value.name === "string" ? value.name : undefined;
  const safeName = errorName && /^[A-Za-z0-9_.-]{1,80}$/.test(errorName) ? errorName : undefined;
  const safeCode = typeof value.code === "string" && /^[A-Z0-9_-]{1,40}$/i.test(value.code) ? value.code : undefined;
  const safeStatus = typeof value.status === "number" && Number.isInteger(value.status) ? value.status : undefined;
  console.error(context, {
    ...(safeName ? { name: safeName.slice(0, 80) } : {}),
    ...(safeCode ? { code: safeCode } : {}),
    ...(safeStatus ? { status: safeStatus } : {}),
  });
};

export const enforceRequestBodyLimit = async ({
  corsHeaders,
  maxBytes,
  request,
  requireJson = false,
}: {
  corsHeaders: HeadersInit;
  maxBytes: number;
  request: Request;
  requireJson?: boolean;
}): Promise<Response | null> => {
  if (requireJson && !/^application\/(?:[a-z0-9.+-]+\+)?json\b/i.test(request.headers.get("content-type") ?? "")) {
    return new Response(JSON.stringify({ error: "Content-Type must be application/json." }), {
      status: 415,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const lengthHeader = request.headers.get("content-length");
  const normalizedLength = lengthHeader?.trim() ?? null;
  const declaredLength = normalizedLength === null ? null : Number(normalizedLength);
  if (normalizedLength !== null && (!/^\d+$/.test(normalizedLength) || !Number.isSafeInteger(declaredLength))) {
    return new Response(JSON.stringify({ error: "Invalid request body length." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (declaredLength !== null && declaredLength > maxBytes) {
    return new Response(JSON.stringify({ error: "Request body is too large." }), {
      status: 413,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!request.body) return null;

  try {
    const reader = request.clone().body?.getReader();
    if (!reader) return null;
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) return null;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return new Response(JSON.stringify({ error: "Request body is too large." }), {
          status: 413,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }
  } catch {
    return new Response(JSON.stringify({ error: "The request body could not be read." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

};

const getRequestSubject = (request: Request) => {
  const address = request.headers.get("cf-connecting-ip")?.trim();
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
