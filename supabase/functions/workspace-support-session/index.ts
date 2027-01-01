import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import type { Database } from "../_shared/database.types.ts";
import { enforceEdgeRateLimit, enforceRequestBodyLimit } from "../_shared/edge-rate-limit.ts";
import { readAdminWorkspaceSupportClaims } from "../_shared/admin-workspace-support.ts";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Cache-Control": "no-store", "Content-Type": "application/json" },
});

const asString = (value: unknown) => typeof value === "string" ? value : "";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const bodyLimit = await enforceRequestBodyLimit({ corsHeaders, maxBytes: 8 * 1024, request, requireJson: true });
  if (bodyLimit) return bodyLimit;

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const authorization = request.headers.get("Authorization");
  const claims = readAdminWorkspaceSupportClaims(authorization);
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return json({ error: "Support session service is not configured." }, 503);
  if (!claims?.authSessionId || !claims.targetUserId) return json({ error: "A valid admin workspace support session is required." }, 403);

  const userClient = createClient<Database>(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization ?? "" } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const adminClient = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user || user.id !== claims.targetUserId) return json({ error: "The support session user could not be verified." }, 401);

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid request body." }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const action = asString(body.action);
  const sessionId = asString(body.sessionId).trim();
  if ((action !== "status" && action !== "end") || !sessionId) {
    return json({ error: "The requested support session does not match this signed-in session." }, 403);
  }

  let sessionQuery = adminClient
    .from("admin_workspace_support_sessions")
    .select("id, admin_user_id, target_user_id, business_id, reason, expires_at, ended_at, auth_session_id")
    .eq("id", sessionId)
    .eq("target_user_id", claims.targetUserId);
  if (claims.hasLegacySupportMarker) {
    if (!claims.legacySessionId || !claims.legacyAdminUserId || sessionId !== claims.legacySessionId) {
      return json({ error: "The requested support session does not match this signed-in session." }, 403);
    }
    sessionQuery = sessionQuery.eq("admin_user_id", claims.legacyAdminUserId);
  } else {
    sessionQuery = sessionQuery.eq("auth_session_id", claims.authSessionId);
  }
  const sessionResponse = await sessionQuery.maybeSingle();
  if (sessionResponse.error) return json({ error: "Could not verify the support session." }, 503);
  const session = sessionResponse.data;
  if (!session) return json({ active: false, error: "This support session has ended." }, 410);

  const rateLimit = await enforceEdgeRateLimit({
    actorKey: `${session.admin_user_id}:${session.id}`,
    adminClient,
    corsHeaders,
    maxRequests: 30,
    request,
    scope: "workspace-support-session",
    windowSeconds: 60,
  });
  if (rateLimit) return rateLimit;

  if (action === "end") {
    const endedAt = session.ended_at ?? new Date().toISOString();
    if (!session.ended_at) {
      const updateResponse = await adminClient
        .from("admin_workspace_support_sessions")
        .update({ ended_at: endedAt })
        .eq("id", sessionId)
        .eq("admin_user_id", session.admin_user_id)
        .eq("target_user_id", claims.targetUserId)
        .is("ended_at", null);
      if (updateResponse.error) return json({ error: "Could not end the support session." }, 503);
      await adminClient.from("audit_logs").insert({
        action: "admin_workspace_support_ended_by_admin",
        actor_user_id: session.admin_user_id,
        business_id: session.business_id,
        detail: { admin_action: true, support_session_id: sessionId, target_user_id: claims.targetUserId },
        entity_id: sessionId,
        entity_type: "admin_workspace_support_session",
        summary: "Admin ended the read-only workspace support session",
      });
    }

    const accessToken = (authorization ?? "").replace(/^Bearer\s+/i, "").trim();
    if (accessToken) {
      await adminClient.auth.admin.signOut(accessToken, "local").catch(() => undefined);
    }
    return json({ active: false, endedAt });
  }

  if (session.ended_at) return json({ active: false, error: "This support session has ended." }, 410);
  if (new Date(asString(session.expires_at)).getTime() <= Date.now()) return json({ active: false, error: "This support session has expired." }, 410);

  const viewedResponse = await adminClient
    .from("admin_workspace_support_sessions")
    .update({ last_viewed_at: new Date().toISOString() })
    .eq("id", sessionId)
    .eq("admin_user_id", session.admin_user_id)
    .eq("target_user_id", claims.targetUserId)
    .is("ended_at", null);
  if (viewedResponse.error) return json({ error: "Could not refresh the support session status." }, 503);
  return json({ active: true, businessId: session.business_id, expiresAt: session.expires_at, reason: session.reason });
});
