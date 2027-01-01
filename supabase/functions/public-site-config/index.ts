import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import type { Database } from "../_shared/database.types.ts";
import { enforceEdgeRateLimit, enforceRequestBodyLimit } from "../_shared/edge-rate-limit.ts";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

const json = (payload: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }
  const bodyLimitResponse = await enforceRequestBodyLimit({ corsHeaders, maxBytes: 4 * 1024, request });
  if (bodyLimitResponse) return bodyLimitResponse;

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    return json({ error: "Public site config is not available." }, 500);
  }

  const adminClient = createClient<Database>(supabaseUrl, supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const rateLimitResponse = await enforceEdgeRateLimit({
    adminClient,
    corsHeaders,
    maxRequests: 120,
    request,
    scope: "public-site-config",
    windowSeconds: 60,
  });
  if (rateLimitResponse) return rateLimitResponse;

  const { data, error } = await adminClient
    .from("platform_config")
    .select("key, value")
    .eq("key", "billing_catalog")
    .maybeSingle();

  if (error) {
    return json({ error: error.message }, 500);
  }

  const billingCatalog = data?.value ?? null;

  return json({
    billingCatalog,
  });
});
